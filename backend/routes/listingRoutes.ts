import crypto from 'crypto';
import { Router } from 'express';
import { db } from '../../database/db';
import type { DietaryType, FoodCategory, FoodListingRecord } from '../../database/schema';
import { eventBus } from '../events';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth';

const VALID_CATEGORIES = new Set<FoodCategory>([
  'Cooked Meals',
  'Bakery',
  'Raw Produce',
  'Packaged Goods',
]);
const VALID_DIETS = new Set<DietaryType>(['Veg', 'Non-Veg', 'Vegan']);

function isSafeImageUrl(url: string): boolean {
  if (!url) return true;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(url)) {
    return true;
  }
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) {
    return url.length < 7_000_000;
  }
  return false;
}

export const listingRouter = Router();

/**
 * GET /api/listings/public
 * Returns live active donor-submitted surplus listings (read-only public board).
 */
listingRouter.get('/public', (_req, res) => {
  const listings = db
    .getEnrichedListings()
    .filter((l) => l.safetyVerified && !['expired', 'safety_flagged'].includes(l.status));
  res.json({ listings });
});

/**
 * GET /api/listings/donor
 * Returns active and historical surplus listings posted by the authenticated donor.
 */
listingRouter.get('/donor', requireAuth, requireRole('donor'), (req: AuthedRequest, res) => {
  const listings = db.getEnrichedListings(req.auth!.userId);
  res.json({ listings });
});

/**
 * POST /api/listings
 * Donor publishes a surplus food batch. Automatically runs the ML Matching Engine
 * to pair it with the highest-ranked eligible nearby NGO / recipient.
 */
listingRouter.post('/', requireAuth, requireRole('donor'), (req: AuthedRequest, res) => {
  const donor = db.findUserById(req.auth!.userId);
  if (!donor) {
    res.status(404).json({ error: 'Donor profile not found.' });
    return;
  }

  const {
    title,
    category,
    dietaryType,
    allergenNotes,
    quantityKg,
    servings,
    expiryHours,
    address,
    lat,
    lng,
    imageUrl,
    freshnessLabel,
    freshnessConfidence,
    safetyRecommendation,
    safetyVerified,
  } = req.body ?? {};

  if (typeof title !== 'string' || title.trim().length < 3) {
    res.status(400).json({ error: 'Enter a clear food title (at least 3 characters).' });
    return;
  }
  if (!VALID_CATEGORIES.has(category)) {
    res.status(400).json({ error: 'Select a valid food category.' });
    return;
  }
  if (!VALID_DIETS.has(dietaryType)) {
    res.status(400).json({ error: 'Select a valid dietary type.' });
    return;
  }

  const parsedQty = Number(quantityKg);
  const parsedServings = Number(servings);
  const parsedExpiryHours = Number(expiryHours);
  const parsedLat = Number(lat);
  const parsedLng = Number(lng);

  if (!Number.isFinite(parsedQty) || parsedQty <= 0 || parsedQty > 500) {
    res.status(400).json({ error: 'Quantity (kg) must be between 0.5 and 500.' });
    return;
  }
  if (!Number.isFinite(parsedServings) || parsedServings < 1 || parsedServings > 2500) {
    res.status(400).json({ error: 'Estimated servings must be at least 1.' });
    return;
  }
  if (!Number.isFinite(parsedExpiryHours) || parsedExpiryHours < 0.5 || parsedExpiryHours > 72) {
    res.status(400).json({ error: 'Safe expiry window must be between 0.5 and 72 hours.' });
    return;
  }
  if (
    !Number.isFinite(parsedLat) ||
    !Number.isFinite(parsedLng) ||
    parsedLat < -90 ||
    parsedLat > 90 ||
    parsedLng < -180 ||
    parsedLng > 180
  ) {
    res.status(400).json({ error: 'Provide valid pickup map coordinates.' });
    return;
  }

  const cleanImage = typeof imageUrl === 'string' && isSafeImageUrl(imageUrl) ? imageUrl : '';
  const nowMs = Date.now();
  const confidence = Number(Math.min(1, Math.max(0, Number(freshnessConfidence ?? 0))).toFixed(2));
  const verified = Boolean(safetyVerified) && freshnessLabel !== 'Spoiled';

  const newListing: FoodListingRecord = {
    id: `listing-${crypto.randomBytes(4).toString('hex')}`,
    donorId: donor.id,
    donorName: donor.name,
    donorPhone: donor.phone,
    title: title.trim().slice(0, 120),
    category,
    dietaryType,
    allergenNotes:
      typeof allergenNotes === 'string' && allergenNotes.trim()
        ? allergenNotes.trim().slice(0, 160)
        : 'None specified',
    quantityKg: Number(parsedQty.toFixed(1)),
    servings: Math.round(parsedServings),
    preparedAt: new Date(nowMs - 15 * 60000).toISOString(),
    expiresAt: new Date(nowMs + parsedExpiryHours * 3600000).toISOString(),
    collectionWindowStart: new Date(nowMs).toISOString(),
    collectionWindowEnd: new Date(nowMs + parsedExpiryHours * 3600000).toISOString(),
    location: {
      lat: parsedLat,
      lng: parsedLng,
      address:
        typeof address === 'string' && address.trim()
          ? address.trim().slice(0, 140)
          : donor.location.address,
    },
    imageUrl: cleanImage,
    freshnessLabel:
      freshnessLabel === 'Fresh' ||
      freshnessLabel === 'Flagged for Review' ||
      freshnessLabel === 'Spoiled' ||
      freshnessLabel === 'Manual Verification Required'
        ? freshnessLabel
        : 'Manual Verification Required',
    freshnessConfidence: confidence,
    safetyRecommendation:
      typeof safetyRecommendation === 'string' && safetyRecommendation.trim()
        ? safetyRecommendation.trim().slice(0, 240)
        : 'Confirmed by donor hygiene verification.',
    safetyVerified: verified,
    status: verified ? 'pending_match' : 'safety_flagged',
    createdAt: new Date(nowMs).toISOString(),
  };

  db.createListing(newListing);

  let match = null;
  if (verified) {
    match = db.createBestMatchForListing(newListing, nowMs);
    if (match) {
      eventBus.emit({
        type: 'new_match_alert',
        message: `New surplus match (${Math.round(match.matchScore * 100)}% score): "${newListing.title}" (${newListing.quantityKg} kg) matched to ${match.ngoName}.`,
        listingId: newListing.id,
        matchId: match.id,
        targetRole: 'ngo',
        timestamp: new Date().toISOString(),
      });
    } else {
      eventBus.emit({
        type: 'listing_status_updated',
        message: `New surplus posted by ${donor.name}: "${newListing.title}" (${newListing.quantityKg} kg). Waiting for an eligible nearby recipient.`,
        listingId: newListing.id,
        targetRole: 'ngo',
        timestamp: new Date().toISOString(),
      });
    }
  }

  res.status(201).json({
    listing: db.getEnrichedListings(donor.id).find((l) => l.id === newListing.id),
    match,
  });
});
