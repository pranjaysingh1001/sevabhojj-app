import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { LocateFixed, LogOut } from 'lucide-react';
import type {
  DietaryType,
  EnrichedListing,
  FoodCategory,
  PublicUser,
  QualityScreeningResult,
} from '../../database/schema';
import { api } from '../lib/api';
import { GENERATED_ASSETS } from '../lib/assets';
import { CountdownText } from '../components/CountdownText';
import { FreshnessScan } from '../components/FreshnessScan';
import { LeafletMap } from '../components/LeafletMap';
import { RoleOnboardingForm } from '../components/RoleOnboardingForm';
import { SafeImage } from '../components/SafeImage';

interface GiveFoodPortalProps {
  donorUser: PublicUser | null;
  onAuthenticated: (user: PublicUser) => void;
  onSignOut: () => void;
  onDataChanged: () => void;
}

const CATEGORIES: FoodCategory[] = ['Cooked Meals', 'Bakery', 'Raw Produce', 'Packaged Goods'];
const DIETS: DietaryType[] = ['Veg', 'Vegan', 'Non-Veg'];

const CATEGORY_DEFAULT_IMAGE: Record<FoodCategory, string> = {
  'Cooked Meals': GENERATED_ASSETS.banquetBiryani,
  Bakery: GENERATED_ASSETS.artisanBakery,
  'Raw Produce': GENERATED_ASSETS.freshProduce,
  'Packaged Goods': GENERATED_ASSETS.communityHandover,
};

const STATUS_LABELS: Record<EnrichedListing['status'], { label: string; color: string }> = {
  pending_match: { label: 'Waiting for Nearby Recipient', color: 'text-[#8A7E70]' },
  ngo_assigned: { label: 'Matched to Recipient NGO', color: 'text-[#C1440E]' },
  volunteer_en_route: { label: 'Volunteer En Route', color: 'text-[#B45309]' },
  picked_up: { label: 'Food Collected · In Transit', color: 'text-[#B45309]' },
  delivered: { label: 'Delivered Safely', color: 'text-[#166534]' },
  expired: { label: 'Expired', color: 'text-[#B91C1C]' },
  safety_flagged: { label: 'Blocked by Safety Check', color: 'text-[#B91C1C]' },
};

export function GiveFoodPortal({
  donorUser,
  onAuthenticated,
  onSignOut,
  onDataChanged,
}: GiveFoodPortalProps) {
  const [listings, setListings] = useState<EnrichedListing[]>([]);
  const [loadingListings, setLoadingListings] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<FoodCategory>('Cooked Meals');
  const [dietaryType, setDietaryType] = useState<DietaryType>('Veg');
  const [quantityKg, setQuantityKg] = useState('15');
  const [servings, setServings] = useState('45');
  const [expiryHours, setExpiryHours] = useState('5');
  const [allergenNotes, setAllergenNotes] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState(28.6139);
  const [lng, setLng] = useState(77.209);

  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [screeningResult, setScreeningResult] = useState<QualityScreeningResult | null>(null);
  const [manualHygieneConfirmed, setManualHygieneConfirmed] = useState(false);
  const [scanResetKey, setScanResetKey] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);

  const loadListings = useCallback(async () => {
    if (!donorUser) return;
    setLoadingListings(true);
    try {
      const res = await api.getDonorListings();
      setListings(res.listings);
    } catch {
      // ignore if session expired
    } finally {
      setLoadingListings(false);
    }
  }, [donorUser]);

  useEffect(() => {
    if (donorUser) {
      setAddress((prev) => prev || donorUser.location.address);
      setLat(donorUser.location.lat);
      setLng(donorUser.location.lng);
      loadListings();
    } else {
      setListings([]);
    }
  }, [donorUser, loadListings]);

  useEffect(() => {
    return () => {
      if (previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  if (!donorUser) {
    return (
      <section className="py-12 lg:py-16 bg-[#FBF4E8]">
        <div className="max-w-[1140px] mx-auto px-6">
          <div className="max-w-3xl mx-auto mb-6">
            <p className="text-sm font-bold text-[#C1440E] mb-1">Give Surplus Food</p>
            <h1 className="font-display text-3xl sm:text-4xl text-[#201912]">
              Donor Registration &amp; Sign In
            </h1>
            <p className="text-sm text-[#3A2E22]/85 mt-1">
              Enter your kitchen, restaurant, event, or household details once. Then post surplus
              meals anytime so SevaBhojj can match you with nearby NGOs and food recipients.
            </p>
          </div>
          <RoleOnboardingForm
            role="donor"
            title="Set Up Your Food Donor Profile"
            subtitle="Your address and map pin are used by the matching engine to pair you with the closest eligible shelter or recipient."
            onSuccess={onAuthenticated}
          />
        </div>
      </section>
    );
  }

  const handleQuantityChange = (val: string) => {
    setQuantityKg(val);
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) {
      setServings(String(Math.max(1, Math.round(num * 3))));
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setSubmitError('Geolocation is unavailable in this browser. Click on the map instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(4)));
        setLng(Number(pos.coords.longitude.toFixed(4)));
        setSubmitError(null);
      },
      () => {
        setSubmitError('Location permission denied. Click on the map to adjust the pickup pin.');
      }
    );
  };

  const isExplicitlyBlockedByAi =
    screeningResult !== null &&
    !screeningResult.safety_approved &&
    screeningResult.status !== 'Manual Verification Required';

  const canPublish =
    !isExplicitlyBlockedByAi &&
    (screeningResult?.safety_approved === true || manualHygieneConfirmed);

  const handlePublish = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitNotice(null);

    if (title.trim().length < 2) {
      setSubmitError('Enter a clear food title (e.g., Fresh Vegetable Pulao & Dal Trays).');
      return;
    }
    if (!address.trim()) {
      setSubmitError('Enter the pickup street address.');
      return;
    }
    if (isExplicitlyBlockedByAi) {
      setSubmitError(
        'This food batch was flagged as unsafe by AI visual screening and cannot be posted for donation.'
      );
      return;
    }
    if (!canPublish) {
      setSubmitError(
        'Either run the AI freshness check on a food photo or confirm the donor hygiene checklist below.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const imageUrl =
        previewUrl && previewUrl.length < 6_500_000 ? previewUrl : CATEGORY_DEFAULT_IMAGE[category];

      const res = await api.createListing({
        title: title.trim(),
        category,
        dietaryType,
        allergenNotes: allergenNotes.trim() || 'None reported',
        quantityKg: Number(quantityKg),
        servings: Number(servings),
        expiryHours: Number(expiryHours),
        address: address.trim(),
        lat,
        lng,
        imageUrl,
        freshnessLabel: screeningResult?.status ?? 'Manual Verification Required',
        freshnessConfidence: screeningResult?.confidence ?? 0,
        safetyRecommendation:
          screeningResult?.recommendation ??
          'Donor self-certified sealed hygienic packaging; volunteer will inspect at pickup.',
        safetyVerified: true,
      });

      setSubmitNotice(
        res.match
          ? `Surplus posted and immediately matched to a nearby NGO! Track progress on the right.`
          : `Surplus posted to the live board. As soon as an eligible nearby NGO or recipient registers, SevaBhojj will auto-match it.`
      );

      setTitle('');
      setAllergenNotes('');
      setPreviewUrl('');
      setScreeningResult(null);
      setManualHygieneConfirmed(false);
      setScanResetKey((k) => k + 1);

      await loadListings();
      onDataChanged();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to publish food listing.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="py-10 lg:py-12 bg-[#FBF4E8]">
      <div className="max-w-[1140px] mx-auto px-6">
        {/* Donor Header Bar */}
        <div className="bg-[#201912] text-[#FFFBF4] rounded-md p-6 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#E8A33D] mb-1">
              Food Donor Portal · {donorUser.organizationType || 'Donor'}
            </p>
            <h1 className="font-display text-3xl text-[#FFFBF4]">{donorUser.name}</h1>
            <p className="text-sm text-[#FBF4E8]/80 mt-0.5">
              {donorUser.location.address} · {donorUser.phone}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 rounded border border-[#8A7E70]/60 text-xs font-semibold text-[#FFFBF4] hover:bg-[#3A2E22] transition-colors cursor-pointer self-start sm:self-center whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out / Switch Donor
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Surplus Upload & AI Freshness Check */}
          <div className="lg:col-span-7 bg-[#FFFBF4] border border-[#8A7E70]/45 rounded-md p-6 shadow-[0_2px_10px_rgba(32,25,18,0.08)]">
            <h2 className="font-display text-2xl text-[#201912] mb-1">
              Post Surplus Food Donation
            </h2>
            <p className="text-sm text-[#3A2E22]/85 mb-6">
              Add meal details and screen a photo for freshness. Eligible nearby NGOs and recipients
              are ranked automatically via Haversine distance, urgency, and capacity.
            </p>

            <form onSubmit={handlePublish} className="space-y-5">
              <div>
                <label htmlFor="donor-food-title" className="block text-xs font-semibold text-[#201912] mb-1.5">
                  Food Item / Meal Description
                </label>
                <input
                  id="donor-food-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Fresh Vegetable Biryani & Dal Trays"
                  className="w-full px-3.5 py-2.5 rounded bg-white border border-[#8A7E70]/45 text-sm text-[#201912] focus:outline-none focus:border-[#C1440E]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="donor-category" className="block text-xs font-semibold text-[#201912] mb-1.5">
                    Food Category
                  </label>
                  <select
                    id="donor-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as FoodCategory)}
                    className="w-full px-3.5 py-2.5 rounded bg-white border border-[#8A7E70]/45 text-sm text-[#201912] focus:outline-none focus:border-[#C1440E]"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="donor-diet" className="block text-xs font-semibold text-[#201912] mb-1.5">
                    Dietary Type
                  </label>
                  <select
                    id="donor-diet"
                    value={dietaryType}
                    onChange={(e) => setDietaryType(e.target.value as DietaryType)}
                    className="w-full px-3.5 py-2.5 rounded bg-white border border-[#8A7E70]/45 text-sm text-[#201912] focus:outline-none focus:border-[#C1440E]"
                  >
                    {DIETS.map((diet) => (
                      <option key={diet} value={diet}>
                        {diet}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="donor-kg" className="block text-xs font-semibold text-[#201912] mb-1.5">
                    Quantity (kg)
                  </label>
                  <input
                    id="donor-kg"
                    type="number"
                    min="1"
                    max="500"
                    step="0.5"
                    required
                    value={quantityKg}
                    onChange={(e) => handleQuantityChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded bg-white border border-[#8A7E70]/45 text-sm font-mono-tabular text-[#201912]"
                  />
                </div>
                <div>
                  <label htmlFor="donor-servings" className="block text-xs font-semibold text-[#201912] mb-1.5">
                    Est. Servings
                  </label>
                  <input
                    id="donor-servings"
                    type="number"
                    min="1"
                    max="2000"
                    required
                    value={servings}
                    onChange={(e) => setServings(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded bg-white border border-[#8A7E70]/45 text-sm font-mono-tabular text-[#201912]"
                  />
                </div>
                <div>
                  <label htmlFor="donor-expiry" className="block text-xs font-semibold text-[#201912] mb-1.5">
                    Safe Window (Hours)
                  </label>
                  <input
                    id="donor-expiry"
                    type="number"
                    min="1"
                    max="48"
                    step="0.5"
                    required
                    value={expiryHours}
                    onChange={(e) => setExpiryHours(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded bg-white border border-[#8A7E70]/45 text-sm font-mono-tabular text-[#201912]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="donor-allergens" className="block text-xs font-semibold text-[#201912] mb-1.5">
                  Allergens &amp; Packaging Notes
                </label>
                <input
                  id="donor-allergens"
                  type="text"
                  value={allergenNotes}
                  onChange={(e) => setAllergenNotes(e.target.value)}
                  placeholder="e.g., Contains dairy/nuts · Packed in foil-sealed steel trays"
                  className="w-full px-3.5 py-2.5 rounded bg-white border border-[#8A7E70]/45 text-sm text-[#201912]"
                />
              </div>

              {/* Dedicated Freshness Scan Component (AI Quality & Shelf-Life Estimate) */}
              <FreshnessScan
                foodTitle={title}
                foodCategory={category}
                currentExpiryHours={expiryHours}
                previewUrl={previewUrl}
                screeningResult={screeningResult}
                manualHygieneConfirmed={manualHygieneConfirmed}
                resetKey={scanResetKey}
                onPreviewChange={setPreviewUrl}
                onResultChange={setScreeningResult}
                onApplyShelfLife={(hours) => setExpiryHours(String(hours))}
                onManualHygieneChange={setManualHygieneConfirmed}
              />

              {/* Pickup Address & Pin */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="donor-pickup-address" className="text-xs font-semibold text-[#201912]">
                    Pickup Address &amp; Map Coordinates
                  </label>
                  <button
                    type="button"
                    onClick={handleUseGps}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#C1440E] hover:text-[#E05E22] cursor-pointer"
                  >
                    <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                    Use My GPS
                  </button>
                </div>
                <input
                  id="donor-pickup-address"
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street address, landmark, pickup gate"
                  className="w-full px-3.5 py-2.5 rounded bg-white border border-[#8A7E70]/45 text-sm text-[#201912]"
                />
                <LeafletMap
                  center={{ lat, lng }}
                  zoom={13}
                  heightClass="h-44"
                  ariaLabel="Pickup location pin map"
                  markers={[
                    {
                      lat,
                      lng,
                      label: donorUser.name,
                      detail: address || 'Pickup point',
                      kind: 'donor',
                    },
                  ]}
                  onSelectLocation={(newLat, newLng) => {
                    setLat(newLat);
                    setLng(newLng);
                  }}
                />
                <p className="text-xs text-[#8A7E70] font-mono-tabular">
                  Pickup Pin: {lat.toFixed(4)}, {lng.toFixed(4)}
                </p>
              </div>

              {submitError && (
                <p role="alert" className="text-sm font-semibold text-[#B91C1C]">
                  {submitError}
                </p>
              )}

              {submitNotice && (
                <p role="status" className="text-sm font-semibold text-[#166534]">
                  {submitNotice}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || isExplicitlyBlockedByAi}
                data-testid="publish-donation-btn"
                className="w-full py-3.5 px-6 rounded bg-[#C1440E] text-[#FFFBF4] text-sm font-semibold hover:bg-[#E05E22] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Posting Surplus & Running Matcher...'
                  : 'Publish Surplus Food & Match Nearby NGO'}
              </button>
            </form>
          </div>

          {/* Right: Donor's Active Listings & Pickup Tracker */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-2xl text-[#201912]">Your Posted Donations</h2>
              <span className="font-mono-tabular text-xs font-semibold text-[#8A7E70]">
                {listings.length} total
              </span>
            </div>

            {loadingListings ? (
              <p className="text-sm text-[#8A7E70]">Loading your posted batches...</p>
            ) : listings.length === 0 ? (
              <div className="bg-[#FFFBF4] border border-[#8A7E70]/35 rounded-md p-6">
                <p className="font-display text-xl text-[#201912] mb-1">No Donations Posted Yet</p>
                <p className="text-sm text-[#3A2E22]/85">
                  Use the form on the left to list your first surplus meal batch. Live matching and
                  volunteer pickup progress will appear right here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {listings.map((item) => {
                  const stage = STATUS_LABELS[item.status] || {
                    label: item.status,
                    color: 'text-[#3A2E22]',
                  };
                  return (
                    <article
                      key={item.id}
                      data-testid="donor-listing-card"
                      className="bg-[#FFFBF4] border border-[#8A7E70]/45 rounded-md p-4 shadow-[0_2px_8px_rgba(32,25,18,0.06)]"
                    >
                      <div className="flex gap-3.5">
                        <div className="w-20 h-20 rounded overflow-hidden shrink-0 bg-[#EFE6D6]">
                          <SafeImage
                            src={item.imageUrl}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className={`text-xs font-bold ${stage.color} mb-0.5`}>{stage.label}</p>
                          <h3 className="font-display text-lg text-[#201912] leading-snug">
                            {item.title}
                          </h3>
                          <p className="text-xs text-[#8A7E70] mt-0.5">
                            {item.category} · {item.dietaryType} · {item.quantityKg} kg ({item.servings} servings)
                          </p>
                          <div className="mt-1.5">
                            <CountdownText expiresAt={item.expiresAt} />
                          </div>
                        </div>
                      </div>

                      {item.activeMatch ? (
                        <div className="mt-3 pt-3 border-t border-[#8A7E70]/25 text-xs space-y-1 text-[#3A2E22]">
                          <p>
                            <span className="font-semibold text-[#201912]">Matched Recipient:</span>{' '}
                            {item.activeMatch.ngoName} ({item.activeMatch.donorToNgoKm} km · Score{' '}
                            <span className="font-mono-tabular font-semibold">
                              {Math.round(item.activeMatch.matchScore * 100)}%
                            </span>
                            )
                          </p>
                          {item.activeMatch.volunteerName ? (
                            <p>
                              <span className="font-semibold text-[#201912]">Volunteer:</span>{' '}
                              {item.activeMatch.volunteerName} ({item.activeMatch.volunteerPhone})
                            </p>
                          ) : (
                            <p className="text-[#8A7E70]">
                              {item.activeMatch.status === 'proposed'
                                ? 'Awaiting recipient acceptance...'
                                : 'Accepted by recipient — waiting for an available volunteer.'}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="mt-3 pt-3 border-t border-[#8A7E70]/25 text-xs text-[#8A7E70]">
                          Waiting for an eligible nearby NGO or recipient to join and claim this batch.
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
