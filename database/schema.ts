export type UserRole = 'donor' | 'ngo' | 'volunteer';

export type FoodCategory =
  | 'Cooked Meals'
  | 'Bakery'
  | 'Raw Produce'
  | 'Packaged Goods';

export type DietaryType = 'Veg' | 'Non-Veg' | 'Vegan';

export type ListingStatus =
  | 'pending_match'
  | 'ngo_assigned'
  | 'volunteer_en_route'
  | 'picked_up'
  | 'delivered'
  | 'expired'
  | 'safety_flagged';

export type MatchStatus =
  | 'proposed'
  | 'ngo_accepted'
  | 'volunteer_assigned'
  | 'picked_up'
  | 'delivered'
  | 'rejected';

export interface GeoLocation {
  lat: number;
  lng: number;
  address: string;
}

/**
 * Core Entity 1: Users (Donors, NGOs/Recipients, Volunteers)
 */
export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  organizationType?: string;
  phone: string;
  location: GeoLocation;
  dietaryTags: DietaryType[];
  storageCapacityKg: number;
  dailyMealRequirement?: number;
  maxServiceRadiusKm?: number;
  isAvailable: boolean;
  createdAt: string;
}

export type PublicUser = Omit<UserRecord, 'passwordHash'>;

/**
 * AI Vision Food Safety Verdict
 */
export interface QualityScreeningResult {
  model: string;
  status: 'Fresh' | 'Flagged for Review' | 'Spoiled' | 'Manual Verification Required';
  confidence: number;
  safety_approved: boolean;
  estimated_shelf_life_hours: number | null;
  quality_score: number | null;
  storage_guidance?: string;
  recommendation: string;
  source?: 'gemini-vision' | 'fallback';
}

/**
 * Core Entity 2: FoodListings (Surplus food posted by donors)
 */
export interface FoodListingRecord {
  id: string;
  donorId: string;
  donorName: string;
  donorPhone: string;
  title: string;
  category: FoodCategory;
  dietaryType: DietaryType;
  allergenNotes: string;
  quantityKg: number;
  servings: number;
  preparedAt: string;
  expiresAt: string;
  collectionWindowStart: string;
  collectionWindowEnd: string;
  location: GeoLocation;
  imageUrl: string;
  freshnessLabel: QualityScreeningResult['status'];
  freshnessConfidence: number;
  safetyRecommendation: string;
  safetyVerified: boolean;
  status: ListingStatus;
  createdAt: string;
}

export interface MatchScoreBreakdown {
  proximityTerm: number;
  urgencyTerm: number;
  capacityFitTerm: number;
  volunteerTerm: number;
}

/**
 * Core Entity 3: Matches (Bipartite Donor-to-Recipient pairing & volunteer dispatch)
 */
export interface MatchRecord {
  id: string;
  listingId: string;
  ngoId: string;
  ngoName: string;
  ngoAddress: string;
  ngoPhone: string;
  ngoLocation: GeoLocation;
  volunteerId: string | null;
  volunteerName: string | null;
  volunteerPhone: string | null;
  volunteerLocation: GeoLocation | null;
  matchScore: number;
  breakdown: MatchScoreBreakdown;
  donorToNgoKm: number;
  volunteerToDonorKm: number;
  status: MatchStatus;
  safetyConfirmedAtPickup: boolean;
  matchedAt: string;
  acceptedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
}

/**
 * Core Entity 4: HistoricalSurplusLogs (Feeds time-series demand & surplus forecasting)
 */
export interface HistoricalSurplusLog {
  id: string;
  date: string;
  dayOfWeek: number;
  isWeekend: boolean;
  donorType: string;
  surplusKg: number;
  demandKg: number;
}

export interface EnrichedListing extends FoodListingRecord {
  activeMatch: MatchRecord | null;
  rejectedNgoIds: string[];
}

export interface EnrichedMatch extends MatchRecord {
  listing: FoodListingRecord;
}

export interface ForecastDay {
  date: string;
  dayLabel: string;
  predicted_surplus_kg: number;
  predicted_demand_kg: number;
  peak_alert: boolean;
  peak_reason?: string;
}

export interface ForecastResponse {
  model: string;
  basedOnRecords: number;
  metric_mae_kg: number;
  forecast: ForecastDay[];
}

export interface BenchmarkMetrics {
  strategy: 'AI Weighted Matching' | 'FCFS Baseline';
  avgRoutingDistanceKm: number;
  avgMatchLatencyMin: number;
  expiryLossRatePct: number;
  successfulRescueRatePct: number;
  dietaryCompliancePct: number;
}

export interface LiveKpis {
  totalKgRescued: number;
  totalMealsDelivered: number;
  activeListingsCount: number;
  registeredDonorsCount: number;
  registeredRecipientsCount: number;
  registeredVolunteersCount: number;
  deliveredRescuesCount: number;
  avgCollectionLatencyMin: number | null;
  activeRescueRatePct: number | null;
}

export interface EvaluationResponse {
  kpis: LiveKpis;
  simulation: {
    simulatedEvents: number;
    comparison: BenchmarkMetrics[];
    improvements: {
      distanceReductionPct: number;
      latencyReductionPct: number;
      rescueRateGainPct: number;
    };
  } | null;
  mlModels: {
    lstmForecast: {
      name: string;
      architecture: string;
      lookbackDays: number;
    };
    visionScreening: {
      name: string;
      architecture: string;
      safetyThreshold: number;
    };
  };
}

export interface RealtimeEvent {
  type:
    | 'new_match_alert'
    | 'pickup_request'
    | 'listing_status_updated'
    | 'expiry_warning';
  message: string;
  listingId?: string;
  matchId?: string;
  targetRole?: UserRole;
  timestamp: string;
}

export interface DatabaseSnapshot {
  users: UserRecord[];
  listings: FoodListingRecord[];
  matches: MatchRecord[];
  historicalLogs: HistoricalSurplusLog[];
}
