import type {
  DietaryType,
  FoodListingRecord,
  MatchScoreBreakdown,
  UserRecord,
} from '../database/schema';

export interface MatchingWeights {
  w1Proximity: number;
  w2Urgency: number;
  w3CapacityFit: number;
  w4VolunteerProximity: number;
}

export const DEFAULT_MATCHING_WEIGHTS: MatchingWeights = {
  w1Proximity: 0.35,
  w2Urgency: 0.25,
  w3CapacityFit: 0.20,
  w4VolunteerProximity: 0.20,
};

export const MIN_PERISHABILITY_BUFFER_MINUTES = 30;
export const DEFAULT_MAX_SERVICE_RADIUS_KM = 15;
export const EARTH_RADIUS_KM = 6371;

export interface RankedNgoCandidate {
  ngo: UserRecord;
  nearestVolunteer: UserRecord | null;
  donorToNgoKm: number;
  volunteerToDonorKm: number;
  matchScore: number;
  breakdown: MatchScoreBreakdown;
}

/**
 * Stage 2: Great-circle geospatial distance (km) via the Haversine formula.
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const deltaPhi = toRad(lat2 - lat1);
  const deltaLambda = toRad(lng2 - lng1);

  const sinDPhi = Math.sin(deltaPhi / 2);
  const sinDLambda = Math.sin(deltaLambda / 2);
  const a =
    sinDPhi * sinDPhi +
    Math.cos(phi1) * Math.cos(phi2) * sinDLambda * sinDLambda;
  const clampedA = Math.min(1, Math.max(0, a));
  const distance = 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(clampedA), Math.sqrt(1 - clampedA));
  return Number(distance.toFixed(2));
}

export function isDietaryCompatible(
  listingDiet: DietaryType,
  ngoAllowedTags: DietaryType[]
): boolean {
  if (!ngoAllowedTags || ngoAllowedTags.length === 0) return true;
  if (listingDiet === 'Vegan' && ngoAllowedTags.includes('Veg')) {
    return true;
  }
  return ngoAllowedTags.includes(listingDiet);
}

/**
 * Stage 1: Hard Constraint Filtering.
 * Blocks unsafe, expired (< 30 min buffer), dietary-mismatched, capacity-exceeded,
 * and out-of-radius recipients automatically.
 */
export function filterEligibleNgos(
  listing: FoodListingRecord,
  ngos: UserRecord[],
  nowMs: number = Date.now(),
  rejectedNgoIds: string[] = [],
  defaultMaxRadiusKm: number = DEFAULT_MAX_SERVICE_RADIUS_KM
): Array<{ ngo: UserRecord; donorToNgoKm: number }> {
  if (!listing.safetyVerified || listing.freshnessLabel === 'Spoiled') {
    return [];
  }

  const expiresAtMs = new Date(listing.expiresAt).getTime();
  const remainingMinutes = (expiresAtMs - nowMs) / 60000;
  if (!Number.isFinite(remainingMinutes) || remainingMinutes <= MIN_PERISHABILITY_BUFFER_MINUTES) {
    return [];
  }

  const rejectedSet = new Set(rejectedNgoIds);
  const eligible: Array<{ ngo: UserRecord; donorToNgoKm: number }> = [];

  for (const ngo of ngos) {
    if (ngo.role !== 'ngo') continue;
    if (rejectedSet.has(ngo.id)) continue;
    if (!isDietaryCompatible(listing.dietaryType, ngo.dietaryTags)) continue;
    if (ngo.storageCapacityKg < listing.quantityKg) continue;

    const donorToNgoKm = haversineDistanceKm(
      listing.location.lat,
      listing.location.lng,
      ngo.location.lat,
      ngo.location.lng
    );
    const maxRadius = ngo.maxServiceRadiusKm ?? defaultMaxRadiusKm;
    if (donorToNgoKm > maxRadius) continue;

    eligible.push({ ngo, donorToNgoKm });
  }

  return eligible;
}

export function findNearestAvailableVolunteer(
  donorLat: number,
  donorLng: number,
  volunteers: UserRecord[]
): { volunteer: UserRecord | null; volunteerToDonorKm: number } {
  const available = volunteers.filter((u) => u.role === 'volunteer' && u.isAvailable);
  if (available.length === 0) {
    return { volunteer: null, volunteerToDonorKm: 10 };
  }

  let best: UserRecord = available[0];
  let bestDist = haversineDistanceKm(donorLat, donorLng, best.location.lat, best.location.lng);

  for (let i = 1; i < available.length; i++) {
    const candidate = available[i];
    const dist = haversineDistanceKm(
      donorLat,
      donorLng,
      candidate.location.lat,
      candidate.location.lng
    );
    if (dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }

  return { volunteer: best, volunteerToDonorKm: bestDist };
}

/**
 * Stage 3: Multi-Criteria Weighted Scoring Function.
 * MatchScore = w1*(1/(d_NGO + 1)) + w2*(min(1, 1/max(T_e, 0.5))) + w3*Q_fit + w4*(1/(d_vol + 1))
 */
export function rankNgoCandidates(
  listing: FoodListingRecord,
  ngos: UserRecord[],
  volunteers: UserRecord[],
  nowMs: number = Date.now(),
  rejectedNgoIds: string[] = [],
  weights: MatchingWeights = DEFAULT_MATCHING_WEIGHTS
): RankedNgoCandidate[] {
  const eligible = filterEligibleNgos(listing, ngos, nowMs, rejectedNgoIds);
  if (eligible.length === 0) return [];

  const maxCapacity = Math.max(
    ...eligible.map((item) => item.ngo.storageCapacityKg),
    listing.quantityKg,
    1
  );
  const expiresAtMs = new Date(listing.expiresAt).getTime();
  const hoursRemaining = Math.max((expiresAtMs - nowMs) / 3600000, 0.5);

  const { volunteer: nearestVolunteer, volunteerToDonorKm } = findNearestAvailableVolunteer(
    listing.location.lat,
    listing.location.lng,
    volunteers
  );

  const urgencyNormalized = Math.min(1, 1 / Math.max(hoursRemaining, 0.5));
  const volunteerProximityNormalized = 1 / (volunteerToDonorKm + 1);

  const ranked: RankedNgoCandidate[] = eligible.map(({ ngo, donorToNgoKm }) => {
    const proximityNormalized = 1 / (donorToNgoKm + 1);
    const capacityFitNormalized = Math.max(
      0,
      1 - Math.abs(ngo.storageCapacityKg - listing.quantityKg) / maxCapacity
    );

    const proximityTerm = weights.w1Proximity * proximityNormalized;
    const urgencyTerm = weights.w2Urgency * urgencyNormalized;
    const capacityFitTerm = weights.w3CapacityFit * capacityFitNormalized;
    const volunteerTerm = weights.w4VolunteerProximity * volunteerProximityNormalized;

    const matchScore = Number(
      Math.min(1, Math.max(0, proximityTerm + urgencyTerm + capacityFitTerm + volunteerTerm)).toFixed(4)
    );

    return {
      ngo,
      nearestVolunteer,
      donorToNgoKm,
      volunteerToDonorKm,
      matchScore,
      breakdown: {
        proximityTerm: Number(proximityTerm.toFixed(4)),
        urgencyTerm: Number(urgencyTerm.toFixed(4)),
        capacityFitTerm: Number(capacityFitTerm.toFixed(4)),
        volunteerTerm: Number(volunteerTerm.toFixed(4)),
      },
    };
  });

  ranked.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    return a.donorToNgoKm - b.donorToNgoKm;
  });

  return ranked;
}
