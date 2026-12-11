import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, LogOut, MapPin, RefreshCw, X } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  DietaryType,
  EnrichedMatch,
  ForecastResponse,
  PublicUser,
} from '../../database/schema';
import { api } from '../lib/api';
import { CountdownText } from '../components/CountdownText';
import { RoleOnboardingForm } from '../components/RoleOnboardingForm';
import { SafeImage } from '../components/SafeImage';

interface FindFoodPortalProps {
  ngoUser: PublicUser | null;
  activeListingsCount: number;
  onAuthenticated: (user: PublicUser) => void;
  onProfileUpdated: (user: PublicUser) => void;
  onSignOut: () => void;
  onDataChanged: () => void;
}

const ALL_DIETS: DietaryType[] = ['Veg', 'Vegan', 'Non-Veg'];

const MATCH_STATUS_LABELS: Record<EnrichedMatch['status'], { label: string; color: string }> = {
  proposed: { label: 'New Match — Action Required', color: 'text-[#C1440E]' },
  ngo_accepted: { label: 'Accepted · Awaiting Volunteer Pickup', color: 'text-[#166534]' },
  volunteer_assigned: { label: 'Volunteer En Route to Donor', color: 'text-[#B45309]' },
  picked_up: { label: 'Collected · En Route to You', color: 'text-[#B45309]' },
  delivered: { label: 'Delivered', color: 'text-[#166534]' },
  rejected: { label: 'Declined & Cascaded', color: 'text-[#8A7E70]' },
};

export function FindFoodPortal({
  ngoUser,
  activeListingsCount,
  onAuthenticated,
  onProfileUpdated,
  onSignOut,
  onDataChanged,
}: FindFoodPortalProps) {
  const [matches, setMatches] = useState<EnrichedMatch[]>([]);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [storageCapacityKg, setStorageCapacityKg] = useState('40');
  const [dailyMealRequirement, setDailyMealRequirement] = useState('100');
  const [maxServiceRadiusKm, setMaxServiceRadiusKm] = useState('15');
  const [dietaryTags, setDietaryTags] = useState<DietaryType[]>(['Veg', 'Vegan']);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  const loadFeed = useCallback(async () => {
    if (!ngoUser) return;
    setLoading(true);
    try {
      const [matchRes, forecastRes] = await Promise.all([
        api.getNgoMatches(),
        api.getForecast(),
      ]);
      setMatches(matchRes.matches);
      setForecast(forecastRes);
      setStorageCapacityKg(String(matchRes.ngo.storageCapacityKg));
      setDailyMealRequirement(String(matchRes.ngo.dailyMealRequirement ?? 100));
      setMaxServiceRadiusKm(String(matchRes.ngo.maxServiceRadiusKm ?? 15));
      setDietaryTags(matchRes.ngo.dietaryTags);
    } catch {
      // ignore if session cleared
    } finally {
      setLoading(false);
    }
  }, [ngoUser]);

  useEffect(() => {
    if (ngoUser) {
      loadFeed();
    } else {
      setMatches([]);
    }
  }, [ngoUser, loadFeed]);

  if (!ngoUser) {
    return (
      <section className="py-12 lg:py-16 bg-[#FBF4E8]">
        <div className="max-w-[1140px] mx-auto px-6">
          <div className="max-w-3xl mx-auto mb-6">
            <p className="text-sm font-bold text-[#166534] mb-1">Find Free Food Nearby</p>
            <h1 className="font-display text-3xl sm:text-4xl text-[#201912]">
              NGO, Shelter &amp; Recipient Registration
            </h1>
            <p className="text-sm text-[#3A2E22]/85 mt-1">
              Share your location, dietary requirements, and storage capacity. SevaBhojj will
              automatically match you with safe nearby surplus food ({activeListingsCount} live{' '}
              {activeListingsCount === 1 ? 'batch' : 'batches'} currently posted).
            </p>
          </div>
          <RoleOnboardingForm
            role="ngo"
            title="Set Up Your Food Recipient Profile"
            subtitle="As soon as you register, SevaBhojj checks all active donor listings within your radius and dietary rules."
            onSuccess={onAuthenticated}
          />
        </div>
      </section>
    );
  }

  const toggleDiet = (diet: DietaryType) => {
    setDietaryTags((prev) =>
      prev.includes(diet) ? prev.filter((d) => d !== diet) : [...prev, diet]
    );
  };

  const handleRespond = async (matchId: string, action: 'accept' | 'decline') => {
    setRespondingId(matchId);
    setActionError(null);
    setActionNotice(null);
    try {
      const res = await api.respondToMatch(matchId, action);
      if (action === 'accept') {
        setActionNotice(
          'Donation accepted! SevaBhojj notified the donor and checked for the nearest available volunteer.'
        );
      } else {
        setActionNotice(
          res.cascadedMatch
            ? 'Offer declined and automatically cascaded to the next highest-ranked NGO.'
            : 'Offer declined. No other eligible NGOs were in range right now.'
        );
      }
      await loadFeed();
      onDataChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update match.');
    } finally {
      setRespondingId(null);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileNotice(null);
    setActionError(null);
    if (dietaryTags.length === 0) {
      setActionError('Select at least one accepted dietary type.');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await api.updateNgoProfile({
        storageCapacityKg: Number(storageCapacityKg),
        dailyMealRequirement: Number(dailyMealRequirement),
        maxServiceRadiusKm: Number(maxServiceRadiusKm),
        dietaryTags,
      });
      setMatches(res.matches);
      onProfileUpdated(res.ngo);
      setProfileNotice('Preferences updated and pending surplus batches re-checked.');
      onDataChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <section className="py-10 lg:py-12 bg-[#FBF4E8]">
      <div className="max-w-[1140px] mx-auto px-6">
        {/* Recipient Header Bar */}
        <div className="bg-[#201912] text-[#FFFBF4] rounded-md p-6 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#E8A33D] mb-1">
              Recipient &amp; NGO Portal · {ngoUser.organizationType || 'NGO / Shelter'}
            </p>
            <h1 className="font-display text-3xl text-[#FFFBF4]">{ngoUser.name}</h1>
            <p className="text-sm text-[#FBF4E8]/80 mt-0.5">
              {ngoUser.location.address} · Capacity {ngoUser.storageCapacityKg} kg · Radius{' '}
              {ngoUser.maxServiceRadiusKm ?? 15} km
            </p>
          </div>
          <div className="flex items-center gap-3 self-start sm:self-center">
            <button
              type="button"
              onClick={loadFeed}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-[#8A7E70]/60 text-xs font-semibold text-[#FFFBF4] hover:bg-[#3A2E22] cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Refresh Feed
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-[#8A7E70]/60 text-xs font-semibold text-[#FFFBF4] hover:bg-[#3A2E22] cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </div>

        {actionNotice && (
          <p role="status" className="mb-5 text-sm font-semibold text-[#166534]">
            {actionNotice}
          </p>
        )}
        {actionError && (
          <p role="alert" className="mb-5 text-sm font-semibold text-[#B91C1C]">
            {actionError}
          </p>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: AI-Ranked Live Donation Feed */}
          <div className="lg:col-span-8 space-y-5">
            <div className="flex items-baseline justify-between">
              <div>
                <h2 className="font-display text-2xl text-[#201912]">
                  AI-Ranked Surplus Food Matches
                </h2>
                <p className="text-xs text-[#8A7E70]">
                  Ranked by proximity (35%), shelf-life urgency (25%), capacity fit (20%), and
                  volunteer availability (20%).
                </p>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-[#8A7E70]">
                {matches.length} {matches.length === 1 ? 'match' : 'matches'}
              </span>
            </div>

            {loading ? (
              <p className="text-sm text-[#8A7E70]">Checking matched surplus food...</p>
            ) : matches.length === 0 ? (
              <div
                data-testid="empty-ngo-matches"
                className="bg-[#FFFBF4] border border-[#8A7E70]/40 rounded-md p-8"
              >
                <p className="font-display text-2xl text-[#201912] mb-2">
                  No Matching Surplus Food Right Now
                </p>
                <p className="text-sm text-[#3A2E22]/85 leading-relaxed">
                  SevaBhojj automatically matches you as soon as a donor within{' '}
                  <span className="font-mono-tabular font-semibold">
                    {ngoUser.maxServiceRadiusKm ?? 15} km
                  </span>{' '}
                  posts safe{' '}
                  <span className="font-semibold">{ngoUser.dietaryTags.join(' / ')}</span> food up
                  to{' '}
                  <span className="font-mono-tabular font-semibold">
                    {ngoUser.storageCapacityKg} kg
                  </span>
                  . You can broaden your radius or dietary preferences on the right at any time.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {matches.map((match) => {
                  const stage = MATCH_STATUS_LABELS[match.status] || {
                    label: match.status,
                    color: 'text-[#3A2E22]',
                  };
                  return (
                    <article
                      key={match.id}
                      data-testid="ngo-match-card"
                      className="bg-[#FFFBF4] border border-[#8A7E70]/45 rounded-md p-5 shadow-[0_2px_10px_rgba(32,25,18,0.08)]"
                    >
                      <div className="flex flex-col sm:flex-row gap-4">
                        <div className="w-full sm:w-32 aspect-[4/3] sm:aspect-square rounded overflow-hidden shrink-0 bg-[#EFE6D6]">
                          <SafeImage
                            src={match.listing.imageUrl}
                            alt={match.listing.title}
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                            <span className={`text-xs font-bold ${stage.color}`}>{stage.label}</span>
                            <span className="font-mono-tabular text-xs font-bold text-[#201912]">
                              Match Score: {Math.round(match.matchScore * 100)}%
                            </span>
                          </div>

                          <h3 className="font-display text-2xl text-[#201912] leading-snug">
                            {match.listing.title}
                          </h3>

                          <p className="text-sm text-[#3A2E22]/90 mt-1 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#C1440E] shrink-0" aria-hidden="true" />
                            <span>
                              {match.listing.donorName} · {match.listing.location.address} (
                              <span className="font-mono-tabular font-semibold">
                                {match.donorToNgoKm} km
                              </span>
                              )
                            </span>
                          </p>

                          <p className="text-xs text-[#8A7E70] mt-1.5">
                            {match.listing.category} · {match.listing.dietaryType} ·{' '}
                            <span className="font-mono-tabular font-semibold text-[#C1440E]">
                              {match.listing.quantityKg} kg ({match.listing.servings} servings)
                            </span>{' '}
                            · Freshness:{' '}
                            <span className="text-[#166534] font-semibold">
                              {match.listing.freshnessLabel}
                            </span>
                          </p>

                          <p className="text-xs text-[#3A2E22]/80 mt-1">
                            Allergens / Notes: {match.listing.allergenNotes}
                          </p>

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <CountdownText expiresAt={match.listing.expiresAt} />
                            <span className="font-mono-tabular text-[#8A7E70]">
                              Prox {Math.round(match.breakdown.proximityTerm * 100)} · Urg{' '}
                              {Math.round(match.breakdown.urgencyTerm * 100)} · Cap{' '}
                              {Math.round(match.breakdown.capacityFitTerm * 100)} · Vol{' '}
                              {Math.round(match.breakdown.volunteerTerm * 100)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {match.status === 'proposed' ? (
                        <div className="mt-4 pt-4 border-t border-[#8A7E70]/25 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            disabled={respondingId === match.id}
                            onClick={() => handleRespond(match.id, 'accept')}
                            data-testid="accept-match-btn"
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded bg-[#166534] text-[#FFFBF4] text-sm font-semibold hover:bg-[#15803D] disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="w-4 h-4" aria-hidden="true" />
                            Accept Food
                          </button>
                          <button
                            type="button"
                            disabled={respondingId === match.id}
                            onClick={() => handleRespond(match.id, 'decline')}
                            data-testid="decline-match-btn"
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded border border-[#8A7E70]/60 text-[#201912] text-sm font-semibold hover:bg-[#FBF4E8] disabled:opacity-50 cursor-pointer"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                            Decline &amp; Cascade
                          </button>
                        </div>
                      ) : (
                        <div className="mt-4 pt-3 border-t border-[#8A7E70]/25 text-xs text-[#3A2E22]">
                          <p>
                            <span className="font-semibold text-[#201912]">Donor Contact:</span>{' '}
                            {match.listing.donorPhone}
                          </p>
                          {match.volunteerName && (
                            <p className="mt-0.5">
                              <span className="font-semibold text-[#201912]">Assigned Volunteer:</span>{' '}
                              {match.volunteerName} ({match.volunteerPhone})
                            </p>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Preferences + 7-Day Forecast */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-[#FFFBF4] border border-[#8A7E70]/45 rounded-md p-5">
              <h2 className="font-display text-xl text-[#201912] mb-1">
                Recipient Matching Profile
              </h2>
              <p className="text-xs text-[#8A7E70] mb-4">
                Updating these constraints immediately checks open donor batches.
              </p>

              <form onSubmit={handleSaveProfile} className="space-y-3.5">
                <div>
                  <label htmlFor="ngo-cap-input" className="block text-xs font-semibold text-[#201912] mb-1">
                    Storage Capacity (kg)
                  </label>
                  <input
                    id="ngo-cap-input"
                    type="number"
                    min="5"
                    max="500"
                    value={storageCapacityKg}
                    onChange={(e) => setStorageCapacityKg(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-white border border-[#8A7E70]/45 text-sm font-mono-tabular text-[#201912]"
                  />
                </div>

                <div>
                  <label htmlFor="ngo-meals-input" className="block text-xs font-semibold text-[#201912] mb-1">
                    Daily Meals Needed
                  </label>
                  <input
                    id="ngo-meals-input"
                    type="number"
                    min="1"
                    max="2000"
                    value={dailyMealRequirement}
                    onChange={(e) => setDailyMealRequirement(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-white border border-[#8A7E70]/45 text-sm font-mono-tabular text-[#201912]"
                  />
                </div>

                <div>
                  <label htmlFor="ngo-radius-input" className="block text-xs font-semibold text-[#201912] mb-1">
                    Max Pickup Radius (km)
                  </label>
                  <input
                    id="ngo-radius-input"
                    type="number"
                    min="2"
                    max="50"
                    value={maxServiceRadiusKm}
                    onChange={(e) => setMaxServiceRadiusKm(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-white border border-[#8A7E70]/45 text-sm font-mono-tabular text-[#201912]"
                  />
                </div>

                <fieldset>
                  <legend className="text-xs font-semibold text-[#201912] mb-1.5">
                    Accepted Dietary Types
                  </legend>
                  <div className="flex flex-wrap gap-3">
                    {ALL_DIETS.map((diet) => (
                      <label key={diet} className="inline-flex items-center gap-1.5 text-xs text-[#201912] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={dietaryTags.includes(diet)}
                          onChange={() => toggleDiet(diet)}
                          className="accent-[#C1440E]"
                        />
                        <span>{diet}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                {profileNotice && (
                  <p className="text-xs font-semibold text-[#166534]">{profileNotice}</p>
                )}

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="w-full py-2.5 px-4 rounded bg-[#201912] text-[#FFFBF4] text-xs font-semibold hover:bg-[#3A2E22] disabled:opacity-50 cursor-pointer"
                >
                  {savingProfile ? 'Saving & Re-Matching...' : 'Save Constraints & Re-Match'}
                </button>
              </form>
            </div>

            {/* 7-Day Forecast Panel */}
            <div className="bg-[#FFFBF4] border border-[#8A7E70]/45 rounded-md p-5">
              <h2 className="font-display text-xl text-[#201912] mb-1">
                7-Day Surplus &amp; Demand Forecast
              </h2>
              <p className="text-xs text-[#8A7E70] mb-4">
                Trained strictly on real logged surplus and recipient acceptances.
              </p>

              {!forecast || forecast.forecast.length === 0 ? (
                <div className="p-4 rounded bg-[#FBF4E8] border border-[#8A7E70]/30 text-xs text-[#3A2E22]/85">
                  No historical donation logs recorded yet. Once donors post meals and recipients
                  accept them, the 7-day forecast curve appears automatically.
                </div>
              ) : (
                <div>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={forecast.forecast} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#8A7E70" strokeOpacity={0.25} />
                        <XAxis dataKey="dayLabel" tick={{ fontSize: 11, fill: '#3A2E22' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#3A2E22' }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#FFFBF4',
                            borderColor: '#8A7E70',
                            fontSize: 12,
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="predicted_surplus_kg"
                          name="Surplus (kg)"
                          stroke="#C1440E"
                          fill="#C1440E"
                          fillOpacity={0.2}
                          strokeWidth={2}
                          isAnimationActive={false}
                        />
                        <Area
                          type="monotone"
                          dataKey="predicted_demand_kg"
                          name="Demand (kg)"
                          stroke="#166534"
                          fill="#166534"
                          fillOpacity={0.14}
                          strokeWidth={2}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="text-xs text-[#8A7E70] mt-2 font-mono-tabular">
                    Based on {forecast.basedOnRecords} logged{' '}
                    {forecast.basedOnRecords === 1 ? 'record' : 'records'} · MAE{' '}
                    {forecast.metric_mae_kg} kg
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
