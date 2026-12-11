import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  findNearestAvailableVolunteer,
  haversineDistanceKm,
  rankNgoCandidates,
} from '../ml-engine/matchingEngine';
import type {
  DatabaseSnapshot,
  EnrichedListing,
  EnrichedMatch,
  FoodListingRecord,
  HistoricalSurplusLog,
  LiveKpis,
  MatchRecord,
  PublicUser,
  UserRecord,
} from './schema';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE = path.resolve(DATA_DIR, 'foodrescue.db.json');

/**
 * Persistent user-driven database layer.
 * Starts completely empty — all donors, recipients/NGOs, volunteers, food listings,
 * matches, and historical logs are created exclusively by real users interacting with the site.
 */
class FoodRescueDatabase {
  private state: DatabaseSnapshot = {
    users: [],
    listings: [],
    matches: [],
    historicalLogs: [],
  };

  constructor() {
    this.loadFromDisk();
  }

  private loadFromDisk() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<DatabaseSnapshot>;
        this.state = {
          users: Array.isArray(parsed.users) ? parsed.users : [],
          listings: Array.isArray(parsed.listings) ? parsed.listings : [],
          matches: Array.isArray(parsed.matches) ? parsed.matches : [],
          historicalLogs: Array.isArray(parsed.historicalLogs) ? parsed.historicalLogs : [],
        };
      } else {
        this.saveToDisk();
      }
    } catch (err) {
      console.error('Database load warning (starting clean):', err);
      this.state = { users: [], listings: [], matches: [], historicalLogs: [] };
    }
  }

  private saveToDisk() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tempFile = `${DB_FILE}.tmp`;
      fs.writeFileSync(tempFile, JSON.stringify(this.state, null, 2), 'utf-8');
      fs.renameSync(tempFile, DB_FILE);
    } catch (err) {
      console.error('Database persistence error:', err);
    }
  }

  public toPublicUser(user: UserRecord): PublicUser {
    const { passwordHash: _hash, ...safe } = user;
    return safe;
  }

  // --- Users CRUD ---
  public findUserByEmail(email: string): UserRecord | undefined {
    const lower = email.trim().toLowerCase();
    return this.state.users.find((u) => u.email.toLowerCase() === lower);
  }

  public findUserById(id: string): UserRecord | undefined {
    return this.state.users.find((u) => u.id === id);
  }

  public getUsersByRole(role: UserRecord['role']): UserRecord[] {
    return this.state.users.filter((u) => u.role === role);
  }

  public createUser(user: UserRecord): UserRecord {
    this.state.users.push(user);
    this.saveToDisk();
    return user;
  }

  public updateUser(id: string, patch: Partial<UserRecord>): UserRecord | null {
    const user = this.findUserById(id);
    if (!user) return null;
    Object.assign(user, patch);
    this.saveToDisk();
    return user;
  }

  // --- FoodListings CRUD ---
  public createListing(listing: FoodListingRecord): FoodListingRecord {
    this.state.listings.unshift(listing);
    this.recordSurplusLog(listing.quantityKg, 0, listing.donorName);
    this.saveToDisk();
    return listing;
  }

  public findListingById(id: string): FoodListingRecord | undefined {
    return this.state.listings.find((l) => l.id === id);
  }

  public getAllListings(): FoodListingRecord[] {
    return this.state.listings;
  }

  public getEnrichedListings(donorId?: string): EnrichedListing[] {
    const nowMs = Date.now();
    let changed = false;

    for (const listing of this.state.listings) {
      if (
        !['delivered', 'expired', 'safety_flagged'].includes(listing.status) &&
        new Date(listing.expiresAt).getTime() <= nowMs
      ) {
        listing.status = 'expired';
        changed = true;
      }
    }
    if (changed) this.saveToDisk();

    const filtered = donorId
      ? this.state.listings.filter((l) => l.donorId === donorId)
      : this.state.listings;

    return filtered.map((listing) => {
      const related = this.state.matches.filter((m) => m.listingId === listing.id);
      const activeMatch = related.find((m) => m.status !== 'rejected') ?? null;
      const rejectedNgoIds = related.filter((m) => m.status === 'rejected').map((m) => m.ngoId);
      return { ...listing, activeMatch, rejectedNgoIds };
    });
  }

  // --- Matches & Dispatch ---
  public findMatchById(id: string): MatchRecord | undefined {
    return this.state.matches.find((m) => m.id === id);
  }

  public createBestMatchForListing(
    listing: FoodListingRecord,
    nowMs: number = Date.now()
  ): MatchRecord | null {
    const rejectedNgoIds = this.state.matches
      .filter((m) => m.listingId === listing.id && m.status === 'rejected')
      .map((m) => m.ngoId);

    const ranked = rankNgoCandidates(
      listing,
      this.getUsersByRole('ngo'),
      this.getUsersByRole('volunteer'),
      nowMs,
      rejectedNgoIds
    );

    if (ranked.length === 0) {
      if (listing.safetyVerified && listing.status !== 'delivered') {
        listing.status = 'pending_match';
      }
      this.saveToDisk();
      return null;
    }

    const best = ranked[0];
    const match: MatchRecord = {
      id: `match-${crypto.randomBytes(4).toString('hex')}`,
      listingId: listing.id,
      ngoId: best.ngo.id,
      ngoName: best.ngo.name,
      ngoAddress: best.ngo.location.address,
      ngoPhone: best.ngo.phone,
      ngoLocation: best.ngo.location,
      volunteerId: null,
      volunteerName: null,
      volunteerPhone: null,
      volunteerLocation: null,
      matchScore: best.matchScore,
      breakdown: best.breakdown,
      donorToNgoKm: best.donorToNgoKm,
      volunteerToDonorKm: best.volunteerToDonorKm,
      status: 'proposed',
      safetyConfirmedAtPickup: false,
      matchedAt: new Date(nowMs).toISOString(),
      acceptedAt: null,
      pickedUpAt: null,
      deliveredAt: null,
    };

    this.state.matches.unshift(match);
    listing.status = 'ngo_assigned';
    this.saveToDisk();
    return match;
  }

  /**
   * Automatically runs the matching engine over any pending listings when a new
   * recipient/NGO registers or updates their dietary/storage settings.
   */
  public matchPendingListings(nowMs: number = Date.now()): MatchRecord[] {
    const created: MatchRecord[] = [];
    for (const listing of this.state.listings) {
      if (listing.status === 'pending_match' && listing.safetyVerified) {
        const match = this.createBestMatchForListing(listing, nowMs);
        if (match) created.push(match);
      }
    }
    return created;
  }

  public dispatchNearestVolunteer(
    match: MatchRecord,
    listing: FoodListingRecord
  ): UserRecord | null {
    const { volunteer, volunteerToDonorKm } = findNearestAvailableVolunteer(
      listing.location.lat,
      listing.location.lng,
      this.getUsersByRole('volunteer')
    );

    match.status = 'ngo_accepted';
    if (!volunteer) {
      listing.status = 'ngo_assigned';
      this.saveToDisk();
      return null;
    }

    match.volunteerId = volunteer.id;
    match.volunteerName = volunteer.name;
    match.volunteerPhone = volunteer.phone;
    match.volunteerLocation = volunteer.location;
    match.volunteerToDonorKm = volunteerToDonorKm;
    listing.status = 'volunteer_en_route';
    this.saveToDisk();
    return volunteer;
  }

  /**
   * Automatically dispatches any NGO-accepted matches waiting for an available volunteer.
   */
  public assignPendingDeliveriesToVolunteers(): MatchRecord[] {
    const assigned: MatchRecord[] = [];
    for (const match of this.state.matches) {
      if (match.status === 'ngo_accepted' && !match.volunteerId) {
        const listing = this.findListingById(match.listingId);
        if (listing) {
          const vol = this.dispatchNearestVolunteer(match, listing);
          if (vol) assigned.push(match);
        }
      }
    }
    return assigned;
  }

  public recalculateVolunteerDistances(volunteer: UserRecord) {
    for (const match of this.state.matches) {
      if (
        match.volunteerId === volunteer.id &&
        match.status !== 'delivered' &&
        match.status !== 'rejected'
      ) {
        const listing = this.findListingById(match.listingId);
        if (listing) {
          match.volunteerLocation = volunteer.location;
          match.volunteerToDonorKm = haversineDistanceKm(
            volunteer.location.lat,
            volunteer.location.lng,
            listing.location.lat,
            listing.location.lng
          );
        }
      }
    }
    this.saveToDisk();
  }

  public getMatchesForNgo(ngoId: string): EnrichedMatch[] {
    const direct = this.state.matches
      .filter((m) => m.ngoId === ngoId)
      .map((match) => {
        const listing = this.findListingById(match.listingId);
        return listing ? { ...match, listing } : null;
      })
      .filter((m): m is EnrichedMatch => m !== null);

    const priority: Record<string, number> = {
      proposed: 0,
      ngo_accepted: 1,
      volunteer_assigned: 2,
      picked_up: 3,
      delivered: 4,
      rejected: 5,
    };

    direct.sort((a, b) => {
      const pa = priority[a.status] ?? 9;
      const pb = priority[b.status] ?? 9;
      if (pa !== pb) return pa - pb;
      return b.matchScore - a.matchScore;
    });

    return direct;
  }

  public getTasksForVolunteer(volunteerId: string): EnrichedMatch[] {
    const tasks = this.state.matches
      .filter((m) => m.volunteerId === volunteerId && m.status !== 'rejected')
      .map((match) => {
        const listing = this.findListingById(match.listingId);
        return listing ? { ...match, listing } : null;
      })
      .filter((m): m is EnrichedMatch => m !== null);

    const order: Record<string, number> = {
      ngo_accepted: 0,
      volunteer_assigned: 1,
      picked_up: 2,
      delivered: 3,
    };
    tasks.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
    return tasks;
  }

  // --- Historical Logs (Auto-Fed by User Transactions) ---
  public recordSurplusLog(surplusKg: number, demandKg: number, donorType: string) {
    const now = new Date();
    const dateKey = now.toISOString().slice(0, 10);
    const existing = this.state.historicalLogs.find((l) => l.date === dateKey);
    if (existing) {
      existing.surplusKg = Number((existing.surplusKg + surplusKg).toFixed(1));
      existing.demandKg = Number((existing.demandKg + demandKg).toFixed(1));
    } else {
      const dow = now.getUTCDay();
      this.state.historicalLogs.push({
        id: `log-${dateKey}`,
        date: dateKey,
        dayOfWeek: dow,
        isWeekend: dow === 0 || dow === 6,
        donorType,
        surplusKg: Number(surplusKg.toFixed(1)),
        demandKg: Number(demandKg.toFixed(1)),
      });
    }
    this.saveToDisk();
  }

  public getHistoricalLogs(): HistoricalSurplusLog[] {
    return this.state.historicalLogs;
  }

  public persist() {
    this.saveToDisk();
  }

  public computeLiveKpis(): LiveKpis {
    const delivered = this.state.listings.filter((l) => l.status === 'delivered');
    const active = this.state.listings.filter(
      (l) => !['delivered', 'expired', 'safety_flagged'].includes(l.status)
    );
    const totalKgRescued = Number(
      delivered.reduce((sum, l) => sum + l.quantityKg, 0).toFixed(1)
    );
    const totalMealsDelivered = delivered.reduce((sum, l) => sum + l.servings, 0);

    const pickedUp = this.state.matches.filter((m) => m.pickedUpAt && m.matchedAt);
    let avgCollectionLatencyMin: number | null = null;
    if (pickedUp.length > 0) {
      const totalMins = pickedUp.reduce((sum, m) => {
        const diff = (new Date(m.pickedUpAt!).getTime() - new Date(m.matchedAt).getTime()) / 60000;
        return sum + Math.max(0.5, diff);
      }, 0);
      avgCollectionLatencyMin = Number((totalMins / pickedUp.length).toFixed(1));
    }

    const verifiedListings = this.state.listings.filter((l) => l.safetyVerified);
    let activeRescueRatePct: number | null = null;
    if (verifiedListings.length > 0) {
      const rescuedOrActive = verifiedListings.filter((l) => l.status !== 'expired').length;
      activeRescueRatePct = Number(((rescuedOrActive / verifiedListings.length) * 100).toFixed(1));
    }

    return {
      totalKgRescued,
      totalMealsDelivered,
      activeListingsCount: active.length,
      registeredDonorsCount: this.getUsersByRole('donor').length,
      registeredRecipientsCount: this.getUsersByRole('ngo').length,
      registeredVolunteersCount: this.getUsersByRole('volunteer').length,
      deliveredRescuesCount: delivered.length,
      avgCollectionLatencyMin,
      activeRescueRatePct,
    };
  }
}

export const db = new FoodRescueDatabase();
