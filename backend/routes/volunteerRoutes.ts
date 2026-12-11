import { Router } from 'express';
import { db } from '../../database/db';
import { eventBus } from '../events';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth';

export const volunteerRouter = Router();

/**
 * GET /api/volunteer/tasks
 * Returns assigned pickup-to-delivery tasks for the authenticated volunteer.
 */
volunteerRouter.get('/tasks', requireAuth, requireRole('volunteer'), (req: AuthedRequest, res) => {
  const volunteer = db.findUserById(req.auth!.userId);
  if (!volunteer) {
    res.status(404).json({ error: 'Volunteer profile not found.' });
    return;
  }

  if (volunteer.isAvailable) {
    db.assignPendingDeliveriesToVolunteers();
  }

  res.json({
    volunteer: db.toPublicUser(volunteer),
    tasks: db.getTasksForVolunteer(volunteer.id),
  });
});

/**
 * PATCH /api/volunteer/availability
 * Updates volunteer online/offline status and live GPS coordinates.
 */
volunteerRouter.patch(
  '/availability',
  requireAuth,
  requireRole('volunteer'),
  (req: AuthedRequest, res) => {
    const volunteer = db.findUserById(req.auth!.userId);
    if (!volunteer) {
      res.status(404).json({ error: 'Volunteer profile not found.' });
      return;
    }

    const { isAvailable, lat, lng, address } = req.body ?? {};
    if (typeof isAvailable === 'boolean') {
      volunteer.isAvailable = isAvailable;
    }
    if (
      typeof lat === 'number' &&
      typeof lng === 'number' &&
      Number.isFinite(lat) &&
      Number.isFinite(lng)
    ) {
      volunteer.location = {
        lat: Math.max(-90, Math.min(90, lat)),
        lng: Math.max(-180, Math.min(180, lng)),
        address:
          typeof address === 'string' && address.trim()
            ? address.trim().slice(0, 120)
            : volunteer.location.address,
      };
    }

    db.recalculateVolunteerDistances(volunteer);
    if (volunteer.isAvailable) {
      db.assignPendingDeliveriesToVolunteers();
    }

    res.json({
      volunteer: db.toPublicUser(volunteer),
      tasks: db.getTasksForVolunteer(volunteer.id),
    });
  }
);

/**
 * PATCH /api/volunteer/tasks/:id/status
 * Advances pickup sequentially: ngo_accepted -> volunteer_assigned -> picked_up -> delivered.
 */
volunteerRouter.patch(
  '/tasks/:id/status',
  requireAuth,
  requireRole('volunteer'),
  (req: AuthedRequest, res) => {
    const match = db.findMatchById(req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Pickup task not found.' });
      return;
    }
    if (match.volunteerId !== req.auth!.userId) {
      res.status(403).json({ error: 'This task belongs to another volunteer.' });
      return;
    }

    const listing = db.findListingById(match.listingId);
    if (!listing) {
      res.status(404).json({ error: 'Associated surplus listing not found.' });
      return;
    }

    const { nextStatus, safetyConfirmed } = req.body ?? {};
    const nowIso = new Date().toISOString();

    if (nextStatus === 'volunteer_assigned' && match.status === 'ngo_accepted') {
      match.status = 'volunteer_assigned';
      listing.status = 'volunteer_en_route';
    } else if (nextStatus === 'picked_up' && match.status === 'volunteer_assigned') {
      if (!safetyConfirmed) {
        res.status(400).json({
          error: 'Confirm the physical container seal and hygiene check before marking collected.',
        });
        return;
      }
      match.status = 'picked_up';
      match.safetyConfirmedAtPickup = true;
      match.pickedUpAt = nowIso;
      listing.status = 'picked_up';
    } else if (nextStatus === 'delivered' && match.status === 'picked_up') {
      match.status = 'delivered';
      match.deliveredAt = nowIso;
      listing.status = 'delivered';
    } else {
      res.status(400).json({
        error: `Invalid status transition from "${match.status}" to "${String(nextStatus)}".`,
      });
      return;
    }

    db.persist();

    eventBus.emit({
      type: 'listing_status_updated',
      message: `${match.volunteerName} marked "${listing.title}" as ${match.status.replace(/_/g, ' ')}.`,
      listingId: listing.id,
      matchId: match.id,
      timestamp: nowIso,
    });

    res.json({ match, listing });
  }
);
