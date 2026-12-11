import test from 'node:test';
import assert from 'node:assert/strict';
import type { FoodListingRecord, HistoricalSurplusLog, UserRecord } from '../database/schema';
import { runFcfsVsWeightedBenchmark } from './fcfsEvaluator';
import { generate7DayForecast } from './forecastingModel';
import {
  filterEligibleNgos,
  haversineDistanceKm,
  isDietaryCompatible,
  rankNgoCandidates,
} from './matchingEngine';

const BASE_NOW = Date.parse('2026-11-25T12:00:00Z');

const testNgos: UserRecord[] = [
  {
    id: 'ngo-close-veg',
    name: 'Local Community Kitchen',
    email: 'kitchen@ngo.test',
    passwordHash: '',
    role: 'ngo',
    phone: '+91-90000-00001',
    location: { lat: 29.3442, lng: 79.5631, address: 'Main Market Road' },
    dietaryTags: ['Veg', 'Vegan'],
    storageCapacityKg: 30,
    maxServiceRadiusKm: 15,
    isAvailable: true,
    createdAt: '2026-11-25T10:00:00Z',
  },
  {
    id: 'ngo-mid-all',
    name: 'District Night Shelter',
    email: 'shelter@ngo.test',
    passwordHash: '',
    role: 'ngo',
    phone: '+91-90000-00002',
    location: { lat: 29.285, lng: 79.548, address: 'Station Road' },
    dietaryTags: ['Veg', 'Non-Veg', 'Vegan'],
    storageCapacityKg: 60,
    maxServiceRadiusKm: 15,
    isAvailable: true,
    createdAt: '2026-11-25T10:00:00Z',
  },
];

const testVolunteers: UserRecord[] = [
  {
    id: 'vol-1',
    name: 'Volunteer One',
    email: 'vol@test.local',
    passwordHash: '',
    role: 'volunteer',
    phone: '+91-90000-00003',
    location: { lat: 29.346, lng: 79.561, address: 'Central Chowk' },
    dietaryTags: [],
    storageCapacityKg: 0,
    isAvailable: true,
    createdAt: '2026-11-25T10:00:00Z',
  },
];

function buildListing(overrides: Partial<FoodListingRecord> = {}): FoodListingRecord {
  return {
    id: 'listing-1',
    donorId: 'donor-1',
    donorName: 'User Restaurant',
    donorPhone: '+91-90000-00000',
    title: 'Fresh Veg Meals',
    category: 'Cooked Meals',
    dietaryType: 'Veg',
    allergenNotes: 'None',
    quantityKg: 20,
    servings: 80,
    preparedAt: new Date(BASE_NOW - 30 * 60000).toISOString(),
    expiresAt: new Date(BASE_NOW + 3 * 3600000).toISOString(),
    collectionWindowStart: new Date(BASE_NOW).toISOString(),
    collectionWindowEnd: new Date(BASE_NOW + 3 * 3600000).toISOString(),
    location: { lat: 29.3455, lng: 79.5625, address: 'Donor Street' },
    imageUrl: '',
    freshnessLabel: 'Fresh',
    freshnessConfidence: 0.94,
    safetyRecommendation: 'Passed',
    safetyVerified: true,
    status: 'pending_match',
    createdAt: new Date(BASE_NOW).toISOString(),
    ...overrides,
  };
}

test('haversineDistanceKm calculates accurate great-circle distance', () => {
  assert.equal(haversineDistanceKm(29.3442, 79.5631, 29.3442, 79.5631), 0);
  const km = haversineDistanceKm(29.3442, 79.5631, 29.2183, 79.513);
  assert.ok(km > 14 && km < 16);
});

test('filterEligibleNgos enforces safety, expiry buffer, dietary, and capacity rules', () => {
  assert.equal(
    filterEligibleNgos(buildListing({ safetyVerified: false }), testNgos, BASE_NOW).length,
    0
  );
  assert.equal(
    filterEligibleNgos(
      buildListing({ expiresAt: new Date(BASE_NOW + 15 * 60000).toISOString() }),
      testNgos,
      BASE_NOW
    ).length,
    0
  );
  const nonVegEligible = filterEligibleNgos(
    buildListing({ dietaryType: 'Non-Veg', quantityKg: 15 }),
    testNgos,
    BASE_NOW
  );
  assert.deepEqual(
    nonVegEligible.map((e) => e.ngo.id),
    ['ngo-mid-all']
  );
  assert.equal(isDietaryCompatible('Vegan', ['Veg']), true);
});

test('rankNgoCandidates scores closest fit highest and cascades cleanly on rejection', () => {
  const ranked = rankNgoCandidates(buildListing(), testNgos, testVolunteers, BASE_NOW);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].ngo.id, 'ngo-close-veg');

  const cascaded = rankNgoCandidates(buildListing(), testNgos, testVolunteers, BASE_NOW, [
    'ngo-close-veg',
  ]);
  assert.equal(cascaded.length, 1);
  assert.equal(cascaded[0].ngo.id, 'ngo-mid-all');
});

test('generate7DayForecast returns empty when no logs exist and builds 7 days once data is logged', () => {
  const empty = generate7DayForecast([]);
  assert.equal(empty.forecast.length, 0);
  assert.equal(empty.basedOnRecords, 0);

  const logs: HistoricalSurplusLog[] = [
    {
      id: 'log-1',
      date: '2026-11-25',
      dayOfWeek: 3,
      isWeekend: false,
      donorType: 'Restaurant',
      surplusKg: 25,
      demandKg: 20,
    },
  ];
  const populated = generate7DayForecast(logs, new Date('2026-11-25T00:00:00Z'));
  assert.equal(populated.forecast.length, 7);
  assert.equal(populated.basedOnRecords, 1);
});

test('FCFS vs AI Weighted Matching benchmark verifies improvement across 80 simulated events', () => {
  const bench = runFcfsVsWeightedBenchmark(80, 20261125);
  assert.ok(bench.comparison[0].avgRoutingDistanceKm < bench.comparison[1].avgRoutingDistanceKm);
  assert.ok(bench.comparison[0].avgMatchLatencyMin < bench.comparison[1].avgMatchLatencyMin);
  assert.ok(
    bench.comparison[0].successfulRescueRatePct > bench.comparison[1].successfulRescueRatePct
  );
});
