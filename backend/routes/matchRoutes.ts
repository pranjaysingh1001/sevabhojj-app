import { Router } from 'express';
import { db } from '../../database/db';
import type { DietaryType } from '../../database/schema';
import { eventBus } from '../events';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth';

const VALID_DIETS = new Set<DietaryType>(['Veg', 'Non-Veg', 'Vegan']);

export const matchRouter = Router();

/**
 * GET /api/matches/ngo
 * Returns AI-ranked surplus food matches for the authenticated recipient / NGO.
 */
matchRouter.get('/ngo', requireAuth, requireRole('ngo'), (req: AuthedRequest, res) => {
  const ngo = db.findUserById(req.auth!.userId);
  if (!ngo) {
    res.status(404).json({ error: 'Recipient profile not found.' });
    return;
  }

  // Ensure any waiting listings that fit this NGO are matched right away
  db.matchPendingListings();

  res.json({
    ngo: db.toPublicUser(ngo),
    matches: db.getMatchesForNgo(ngo.id),
  });
});

/**
 * PATCH /api/matches/ngo/profile
 * Updates recipient/NGO storage capacity, daily meals, radius, and dietary rules,
 * then re-runs matching against waiting donor surplus batches.
 */
matchRouter.patch('/ngo/profile', requireAuth, requireRole('ngo'), (req: AuthedRequest, res) => {
  const ngo = db.findUserById(req.auth!.userId);
  if (!ngo) {
    res.status(404).json({ error: 'Recipient profile not found.' });
    return;
  }

  const { storageCapacityKg, dailyMealRequirement, maxServiceRadiusKm, dietaryTags } = req.body ?? {};
  const patch: Partial<typeof ngo> = {};

  if (storageCapacityKg !== undefined) {
    const cap = Number(storageCapacityKg);
    if (!Number.isFinite(cap) || cap < 5 || cap > 500) {
      res.status(400).json({ error: 'Storage capacity must be between 5 and 500 kg.' });
      return;
    }
    patch.storageCapacityKg = Math.round(cap);
  }

  if (dailyMealRequirement !== undefined) {
    const meals = Number(dailyMealRequirement);
    if (!Number.isFinite(meals) || meals < 1 || meals > 2000) {
      res.status(400).json({ error: 'Daily meal requirement must be between 1 and 2000.' });
      return;
    }
    patch.dailyMealRequirement = Math.round(meals);
  }

  if (maxServiceRadiusKm !== undefined) {
    const rad = Number(maxServiceRadiusKm);
    if (!Number.isFinite(rad) || rad < 2 || rad > 50) {
      res.status(400).json({ error: 'Service radius must be between 2 and 50 km.' });
      return;
    }
    patch.maxServiceRadiusKm = Math.round(rad);
  }

  if (Array.isArray(dietaryTags)) {
    const clean = dietaryTags.filter((t): t is DietaryType => VALID_DIETS.has(t));
    if (clean.length === 0) {
      res.status(400).json({ error: 'Select at least one accepted dietary preference.' });
      return;
    }
    patch.dietaryTags = clean;
  }

  db.updateUser(ngo.id, patch);
  db.matchPendingListings();

  res.json({
    ngo: db.toPublicUser(db.findUserById(ngo.id)!),
    matches: db.getMatchesForNgo(ngo.id),
  });
});

/**
 * PATCH /api/matches/:id/respond
 * Recipient/NGO accepts or declines a proposed match.
 * Accept locks the listing, logs demand, and auto-dispatches the nearest available volunteer.
 * Decline marks rejected and auto-cascades to the next-best eligible NGO.
 */
matchRouter.patch('/:id/respond', requireAuth, requireRole('ngo'), (req: AuthedRequest, res) => {
  const match = db.findMatchById(req.params.id);
  if (!match) {
    res.status(404).json({ error: 'Match proposal not found.' });
    return;
  }
  if (match.ngoId !== req.auth!.userId) {
    res.status(403).json({ error: 'You can only respond to proposals assigned to your profile.' });
    return;
  }
  if (match.status !== 'proposed') {
    res.status(409).json({ error: 'This match proposal has already been handled.' });
    return;
  }

  const listing = db.findListingById(match.listingId);
  if (!listing) {
    res.status(404).json({ error: 'Associated surplus listing not found.' });
    return;
  }

  const { action } = req.body ?? {};
  if (action !== 'accept' && action !== 'decline') {
    res.status(400).json({ error: 'Action must be "accept" or "decline".' });
    return;
  }

  if (action === 'accept') {
    match.acceptedAt = new Date().toISOString();
    const volunteer = db.dispatchNearestVolunteer(match, listing);
    db.recordSurplusLog(0, listing.quantityKg, match.ngoName);

    eventBus.emit({
      type: 'pickup_request',
      message: volunteer
        ? `${match.ngoName} accepted "${listing.title}". Dispatched ${volunteer.name} (${match.volunteerToDonorKm} km away).`
        : `${match.ngoName} accepted "${listing.title}". Ready for volunteer pickup or direct shelter collection.`,
      listingId: listing.id,
      matchId: match.id,
      targetRole: 'volunteer',
      timestamp: new Date().toISOString(),
    });

    res.json({
      match,
      listing,
      dispatchedVolunteer: volunteer ? db.toPublicUser(volunteer) : null,
    });
    return;
  }

  // Decline -> mark rejected and cascade to next eligible recipient
  match.status = 'rejected';
  db.persist();
  const cascadedMatch = db.createBestMatchForListing(listing, Date.now());

  eventBus.emit({
    type: cascadedMatch ? 'new_match_alert' : 'expiry_warning',
    message: cascadedMatch
      ? `${match.ngoName} declined "${listing.title}". Cascaded automatically to ${cascadedMatch.ngoName}.`
      : `${match.ngoName} declined "${listing.title}". Listing returned to open matching queue.`,
    listingId: listing.id,
    matchId: cascadedMatch?.id,
    targetRole: 'ngo',
    timestamp: new Date().toISOString(),
  });

  res.json({ match, cascadedMatch, listing });
});
