import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Router } from 'express';
import { db } from '../../database/db';
import type { DietaryType, UserRecord, UserRole } from '../../database/schema';
import { eventBus } from '../events';
import { signUserToken } from '../middleware/auth';

const VALID_ROLES = new Set<UserRole>(['donor', 'ngo', 'volunteer']);
const VALID_DIETS = new Set<DietaryType>(['Veg', 'Non-Veg', 'Vegan']);

export const authRouter = Router();

/**
 * POST /api/auth/register
 * Registers a real Donor, Recipient/NGO, or Volunteer directly into the database.
 * Automatically triggers matching for pending listings if an NGO registers, or
 * auto-dispatches waiting deliveries if a Volunteer registers.
 */
authRouter.post('/register', async (req, res) => {
  const {
    name,
    email,
    password,
    role,
    phone,
    address,
    lat,
    lng,
    dietaryTags,
    storageCapacityKg,
    dailyMealRequirement,
    maxServiceRadiusKm,
    organizationType,
  } = req.body ?? {};

  if (
    typeof name !== 'string' ||
    name.trim().length < 2 ||
    typeof email !== 'string' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof password !== 'string' ||
    password.length < 6 ||
    !VALID_ROLES.has(role)
  ) {
    res.status(400).json({
      error: 'Please enter a valid name, email, password (minimum 6 characters), and role.',
    });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (db.findUserByEmail(normalizedEmail)) {
    res.status(409).json({
      error: 'An account with this email already exists. Use Sign In instead.',
    });
    return;
  }

  const parsedLat = typeof lat === 'number' && Number.isFinite(lat) ? lat : 28.6139;
  const parsedLng = typeof lng === 'number' && Number.isFinite(lng) ? lng : 77.209;
  const cleanTags: DietaryType[] = Array.isArray(dietaryTags)
    ? dietaryTags.filter((t): t is DietaryType => VALID_DIETS.has(t))
    : ['Veg', 'Vegan'];

  const passwordHash = await bcrypt.hash(password, 10);
  const newUser: UserRecord = {
    id: `${role}-${crypto.randomBytes(4).toString('hex')}`,
    name: name.trim().slice(0, 80),
    email: normalizedEmail,
    passwordHash,
    role,
    organizationType:
      typeof organizationType === 'string' && organizationType.trim()
        ? organizationType.trim().slice(0, 60)
        : role === 'donor'
          ? 'Local Food Donor'
          : role === 'ngo'
            ? 'NGO / Community Recipient'
            : 'Delivery Volunteer',
    phone:
      typeof phone === 'string' && phone.trim() ? phone.trim().slice(0, 24) : 'Not provided',
    location: {
      lat: Math.max(-90, Math.min(90, parsedLat)),
      lng: Math.max(-180, Math.min(180, parsedLng)),
      address:
        typeof address === 'string' && address.trim()
          ? address.trim().slice(0, 140)
          : 'Local Pickup Area',
    },
    dietaryTags: role === 'ngo' ? (cleanTags.length > 0 ? cleanTags : ['Veg']) : [],
    storageCapacityKg:
      role === 'ngo' && Number.isFinite(Number(storageCapacityKg)) && Number(storageCapacityKg) >= 5
        ? Math.min(500, Math.round(Number(storageCapacityKg)))
        : role === 'ngo'
          ? 40
          : 0,
    dailyMealRequirement:
      role === 'ngo' && Number.isFinite(Number(dailyMealRequirement)) && Number(dailyMealRequirement) >= 1
        ? Math.min(2000, Math.round(Number(dailyMealRequirement)))
        : role === 'ngo'
          ? 80
          : undefined,
    maxServiceRadiusKm:
      role === 'ngo' && Number.isFinite(Number(maxServiceRadiusKm)) && Number(maxServiceRadiusKm) >= 2
        ? Math.min(50, Math.round(Number(maxServiceRadiusKm)))
        : role === 'ngo'
          ? 15
          : undefined,
    isAvailable: true,
    createdAt: new Date().toISOString(),
  };

  db.createUser(newUser);

  // Immediately run matching if a new Recipient/NGO joins while surplus food is waiting
  if (role === 'ngo') {
    const newMatches = db.matchPendingListings();
    for (const m of newMatches) {
      eventBus.emit({
        type: 'new_match_alert',
        message: `Matched waiting surplus batch to ${newUser.name} (${m.donorToNgoKm} km away).`,
        listingId: m.listingId,
        matchId: m.id,
        targetRole: 'ngo',
        timestamp: new Date().toISOString(),
      });
    }
  }

  // Immediately assign waiting NGO-accepted deliveries if a new Volunteer joins
  if (role === 'volunteer') {
    const assigned = db.assignPendingDeliveriesToVolunteers();
    for (const m of assigned) {
      eventBus.emit({
        type: 'pickup_request',
        message: `Assigned waiting pickup to ${newUser.name} (${m.volunteerToDonorKm} km from donor).`,
        listingId: m.listingId,
        matchId: m.id,
        targetRole: 'volunteer',
        timestamp: new Date().toISOString(),
      });
    }
  }

  const token = signUserToken(newUser);
  res.status(201).json({ token, user: db.toPublicUser(newUser) });
});

/**
 * POST /api/auth/login
 * Authenticates an existing user using bcrypt password verification.
 */
authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const user = db.findUserByEmail(email);
  if (!user) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signUserToken(user);
  res.json({ token, user: db.toPublicUser(user) });
});
