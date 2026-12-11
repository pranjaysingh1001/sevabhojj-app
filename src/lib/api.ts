import type {
  DietaryType,
  EnrichedListing,
  EnrichedMatch,
  EvaluationResponse,
  FoodCategory,
  ForecastResponse,
  LiveKpis,
  PublicUser,
  QualityScreeningResult,
  UserRole,
} from '../../database/schema';

// Keep JWT strictly in memory (never localStorage or sessionStorage)
let activeToken: string | null = null;

export function setAuthToken(token: string | null) {
  activeToken = token;
}

export function getAuthToken(): string | null {
  return activeToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (activeToken) {
    headers.set('Authorization', `Bearer ${activeToken}`);
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`
    ) as Error & { status?: number; result?: QualityScreeningResult };
    err.status = res.status;
    if (data?.result) err.result = data.result;
    throw err;
  }
  return data as T;
}

export interface SummaryResponse {
  kpis: LiveKpis;
  recentListings: EnrichedListing[];
}

export const api = {
  getSummary: () => apiFetch<SummaryResponse>('/api/analytics/summary'),

  getPublicListings: () => apiFetch<{ listings: EnrichedListing[] }>('/api/listings/public'),

  register: async (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    phone: string;
    address: string;
    lat: number;
    lng: number;
    organizationType?: string;
    storageCapacityKg?: number;
    dailyMealRequirement?: number;
    maxServiceRadiusKm?: number;
    dietaryTags?: DietaryType[];
  }) => {
    const res = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    return res;
  },

  login: async (email: string, password: string) => {
    const res = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(res.token);
    return res;
  },

  predictQuality: async (payload: {
    file: File;
    title: string;
    category: FoodCategory;
  }) => {
    const formData = new FormData();
    formData.append('image', payload.file);
    formData.append('title', payload.title);
    formData.append('category', payload.category);

    return apiFetch<QualityScreeningResult>('/api/ai/predict-quality', {
      method: 'POST',
      body: formData,
    });
  },

  getDonorListings: () => apiFetch<{ listings: EnrichedListing[] }>('/api/listings/donor'),

  createListing: (payload: {
    title: string;
    category: FoodCategory;
    dietaryType: DietaryType;
    allergenNotes: string;
    quantityKg: number;
    servings: number;
    expiryHours: number;
    address: string;
    lat: number;
    lng: number;
    imageUrl: string;
    freshnessLabel: QualityScreeningResult['status'];
    freshnessConfidence: number;
    safetyRecommendation: string;
    safetyVerified: boolean;
  }) =>
    apiFetch<{ listing: EnrichedListing; match: unknown }>('/api/listings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getNgoMatches: () => apiFetch<{ ngo: PublicUser; matches: EnrichedMatch[] }>('/api/matches/ngo'),

  updateNgoProfile: (payload: {
    storageCapacityKg: number;
    dailyMealRequirement: number;
    maxServiceRadiusKm: number;
    dietaryTags: DietaryType[];
  }) =>
    apiFetch<{ ngo: PublicUser; matches: EnrichedMatch[] }>('/api/matches/ngo/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  respondToMatch: (matchId: string, action: 'accept' | 'decline') =>
    apiFetch<{ match: unknown; cascadedMatch?: unknown; listing: unknown }>(
      `/api/matches/${encodeURIComponent(matchId)}/respond`,
      {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      }
    ),

  getVolunteerTasks: () =>
    apiFetch<{ volunteer: PublicUser; tasks: EnrichedMatch[] }>('/api/volunteer/tasks'),

  updateVolunteerAvailability: (payload: {
    isAvailable: boolean;
    lat?: number;
    lng?: number;
    address?: string;
  }) =>
    apiFetch<{ volunteer: PublicUser; tasks: EnrichedMatch[] }>('/api/volunteer/availability', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateVolunteerTaskStatus: (
    matchId: string,
    nextStatus: 'volunteer_assigned' | 'picked_up' | 'delivered',
    safetyConfirmed?: boolean
  ) =>
    apiFetch<{ match: unknown; listing: unknown }>(
      `/api/volunteer/tasks/${encodeURIComponent(matchId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ nextStatus, safetyConfirmed }),
      }
    ),

  getForecast: () => apiFetch<ForecastResponse>('/api/analytics/forecast'),

  getEvaluation: (opts?: { runSimulation?: boolean; events?: number; seed?: number }) => {
    const params = new URLSearchParams();
    if (opts?.runSimulation) {
      params.set('runSimulation', '1');
      params.set('events', String(opts.events ?? 80));
      params.set('seed', String(opts.seed ?? 20261125));
    }
    const qs = params.toString();
    return apiFetch<EvaluationResponse>(`/api/analytics/evaluation${qs ? `?${qs}` : ''}`);
  },
};
