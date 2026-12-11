import { ArrowRight, HandHeart, Truck, UtensilsCrossed } from 'lucide-react';
import type { SummaryResponse } from '../lib/api';
import { GENERATED_ASSETS } from '../lib/assets';
import { CountdownText } from '../components/CountdownText';
import type { ActivePage } from '../components/Header';
import { SafeImage } from '../components/SafeImage';

interface LandingPageProps {
  summary: SummaryResponse | null;
  loading: boolean;
  onSelectPage: (page: ActivePage) => void;
}

const MEDIATOR_STEPS = [
  {
    step: '01',
    title: 'Donors Post Safe Surplus Food',
    description:
      'Restaurants, marriage halls, supermarkets, or households enter meal details, quantity, dietary type, pickup pin, and upload a food photo for AI visual safety screening.',
  },
  {
    step: '02',
    title: 'Intelligent Geospatial Matching',
    description:
      'The matching engine filters eligible nearby NGOs and food recipients by dietary fit, storage capacity, expiry window, and Haversine distance—automatically ranking the best match.',
  },
  {
    step: '03',
    title: 'Recipients Accept & Volunteers Deliver',
    description:
      'The matched NGO or recipient accepts with one click. If declined, the offer cascades automatically to the next shelter. Nearest available volunteers receive mapped pickup-to-delivery routes.',
  },
  {
    step: '04',
    title: 'Live Community Data & Forecasting',
    description:
      'Every donation and delivery updates the platform automatically—feeding real rescue metrics and 7-day surplus/demand forecasts without pre-filled dummy data.',
  },
];

export function LandingPage({ summary, loading, onSelectPage }: LandingPageProps) {
  const kpis = summary?.kpis;
  const recentListings = summary?.recentListings ?? [];

  return (
    <div>
      {/* 1. Introduction Section (Warm Charcoal Hero) */}
      <section className="bg-[#201912] text-[#FFFBF4] py-14 lg:py-20">
        <div className="max-w-[1140px] mx-auto px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-semibold text-[#E8A33D] mb-3">
                Community Surplus Food Mediator
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] leading-[1.08] text-[#E8A33D] mb-5">
                connecting surplus meals with people who need them
              </h1>
              <p className="text-[#FBF4E8]/85 text-base sm:text-lg leading-relaxed max-w-xl mb-6">
                SevaBhojj is a real-time bridge between local businesses or individuals with safe
                surplus food and nearby NGOs, community shelters, and people looking for free meals.
                Everything on this platform is fed and updated directly by users in real time.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <a
                  href="#choose-role"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded bg-[#C1440E] text-[#FFFBF4] text-sm font-semibold hover:bg-[#E05E22] transition-colors whitespace-nowrap"
                >
                  Choose Your Role Below
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => onSelectPage('analytics')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded border border-[#8A7E70]/60 text-[#FFFBF4] text-sm font-semibold hover:bg-[#3A2E22] transition-colors whitespace-nowrap cursor-pointer"
                >
                  View Live Platform Stats
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="relative w-full rounded-md overflow-hidden border border-[#3A2E22] min-h-[260px] lg:h-full">
                <SafeImage
                  src={GENERATED_ASSETS.heroKitchen}
                  alt="Local kitchen team packing freshly cooked surplus food into clean sealed containers for redistribution"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#201912]/90 via-[#201912]/40 to-transparent p-5">
                  <p className="text-xs font-semibold text-[#E8A33D]">
                    Real-Time Two-Sided Redistribution
                  </p>
                  <p className="text-sm text-[#FFFBF4]/95">
                    Donors upload surplus food · AI checks freshness · Nearby recipients receive instant alerts.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Honest Live Platform Counters (Starts at 0 until users add data) */}
          <div className="mt-12 pt-7 border-t border-[#3A2E22] grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="font-mono-tabular text-3xl font-semibold text-[#FFFBF4]">
                {kpis ? `${kpis.activeListingsCount}` : '0'}
              </p>
              <p className="text-sm text-[#FBF4E8]/75 mt-1">Live surplus batches right now</p>
            </div>
            <div>
              <p className="font-mono-tabular text-3xl font-semibold text-[#FFFBF4]">
                {kpis ? `${kpis.totalKgRescued} kg` : '0 kg'}
              </p>
              <p className="text-sm text-[#FBF4E8]/75 mt-1">Total food rescued by users</p>
            </div>
            <div>
              <p className="font-mono-tabular text-3xl font-semibold text-[#E8A33D]">
                {kpis ? `${kpis.totalMealsDelivered}` : '0'}
              </p>
              <p className="text-sm text-[#FBF4E8]/75 mt-1">Meals delivered through SevaBhojj</p>
            </div>
            <div>
              <p className="font-mono-tabular text-3xl font-semibold text-[#FFFBF4]">
                {kpis
                  ? `${kpis.registeredDonorsCount + kpis.registeredRecipientsCount + kpis.registeredVolunteersCount}`
                  : '0'}
              </p>
              <p className="text-sm text-[#FBF4E8]/75 mt-1">Registered donors, NGOs &amp; volunteers</p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Core User Question: Give Food vs. Looking for Free Food */}
      <section id="choose-role" className="py-16 lg:py-20 bg-[#FBF4E8]">
        <div className="max-w-[1140px] mx-auto px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-sm font-bold text-[#C1440E] mb-1">Get Started</p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#201912] mb-2">
              Are You Here to Give Food, or Looking for Free Food?
            </h2>
            <p className="text-base text-[#3A2E22]/85">
              Select your side below to enter your details. Once submitted, SevaBhojj automatically
              matches donors and recipients based on location, dietary rules, and safe shelf life.
            </p>
          </div>

          {/* Primary Two-Card Choice */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div className="bg-[#FFFBF4] border border-[#8A7E70]/45 rounded-md p-7 shadow-[0_2px_10px_rgba(32,25,18,0.08)] flex flex-col justify-between">
              <div>
                <div className="w-11 h-11 rounded bg-[#C1440E]/12 text-[#C1440E] flex items-center justify-center mb-4">
                  <UtensilsCrossed className="w-6 h-6" aria-hidden="true" />
                </div>
                <p className="text-xs font-bold text-[#C1440E] mb-1">Food Donor</p>
                <h3 className="font-display text-3xl text-[#201912] mb-2">
                  I Want to Give Surplus Food
                </h3>
                <p className="text-sm text-[#3A2E22]/90 leading-relaxed mb-6">
                  For restaurants, marriage halls, supermarkets, bakeries, or event hosts with safe
                  extra meals. Post quantity, dietary tags, expiry time, pickup location, and a
                  quick photo—we screen freshness and alert the closest matching NGO automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectPage('give')}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded bg-[#C1440E] text-[#FFFBF4] text-sm font-semibold hover:bg-[#E05E22] transition-colors cursor-pointer"
              >
                Give Surplus Food
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="bg-[#FFFBF4] border border-[#8A7E70]/45 rounded-md p-7 shadow-[0_2px_10px_rgba(32,25,18,0.08)] flex flex-col justify-between">
              <div>
                <div className="w-11 h-11 rounded bg-[#166534]/12 text-[#166534] flex items-center justify-center mb-4">
                  <HandHeart className="w-6 h-6" aria-hidden="true" />
                </div>
                <p className="text-xs font-bold text-[#166534] mb-1">NGO / Shelter / Recipient</p>
                <h3 className="font-display text-3xl text-[#201912] mb-2">
                  I Am Looking for Free Food
                </h3>
                <p className="text-sm text-[#3A2E22]/90 leading-relaxed mb-6">
                  For NGOs, shelters, community kitchens, and local recipients seeking safe surplus
                  meals. Enter your location, dietary rules, and capacity to receive AI-ranked live
                  matches as soon as nearby donors post food.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectPage('find')}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded bg-[#201912] text-[#FFFBF4] text-sm font-semibold hover:bg-[#3A2E22] transition-colors cursor-pointer"
              >
                Find Free Food Nearby
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Secondary Volunteer Strip */}
          <div className="bg-[#FFFBF4] border border-[#8A7E70]/35 rounded-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-4">
              <div className="w-10 h-10 rounded bg-[#E8A33D]/20 text-[#3A2E22] flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-xl text-[#201912]">
                  Want to Help Pick Up &amp; Deliver Meals?
                </h3>
                <p className="text-sm text-[#3A2E22]/85">
                  Register as a local volunteer to receive mapped donor-to-NGO pickup routes when
                  matches are confirmed.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectPage('volunteer')}
              className="px-5 py-2.5 rounded border border-[#8A7E70]/60 text-sm font-semibold text-[#201912] hover:bg-[#FBF4E8] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
            >
              Join as Volunteer
            </button>
          </div>
        </div>
      </section>

      {/* 3. Live User-Fed Surplus Feed (Shows ONLY real listings posted by donors) */}
      <section className="py-14 lg:py-16 bg-[#FFFBF4] border-y border-[#8A7E70]/25">
        <div className="max-w-[1140px] mx-auto px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-sm font-bold text-[#C1440E] mb-1">Live Community Board</p>
              <h2 className="font-display text-3xl text-[#201912]">
                Currently Available Surplus Food
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onSelectPage('find')}
              className="text-sm font-semibold text-[#C1440E] hover:text-[#E05E22] inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            >
              Go to Recipient Feed
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {loading ? (
            <p className="text-sm text-[#8A7E70]">Checking live surplus food board...</p>
          ) : recentListings.length === 0 ? (
            <div
              data-testid="empty-live-board"
              className="bg-[#FBF4E8] border border-[#8A7E70]/35 rounded-md p-8 text-center"
            >
              <p className="font-display text-2xl text-[#201912] mb-2">
                No Surplus Food Posted Yet
              </p>
              <p className="text-sm text-[#3A2E22]/85 max-w-lg mx-auto mb-5">
                This platform contains zero pre-filled sample data. As soon as a local donor posts
                surplus food, it appears here automatically and gets matched to registered NGOs and
                recipients.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onSelectPage('give')}
                  className="px-5 py-2.5 rounded bg-[#C1440E] text-[#FFFBF4] text-sm font-semibold hover:bg-[#E05E22] cursor-pointer"
                >
                  Post First Surplus Donation
                </button>
                <button
                  type="button"
                  onClick={() => onSelectPage('find')}
                  className="px-5 py-2.5 rounded border border-[#8A7E70]/60 text-[#201912] text-sm font-semibold hover:bg-[#FFFBF4] cursor-pointer"
                >
                  Register as Food Recipient
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {recentListings.map((item) => (
                <article
                  key={item.id}
                  data-testid="public-listing-card"
                  className="bg-[#FBF4E8] border border-[#8A7E70]/40 rounded-md p-5 flex flex-col"
                >
                  <div className="aspect-[4/3] w-full rounded overflow-hidden mb-4 bg-[#EFE6D6]">
                    <SafeImage
                      src={item.imageUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="text-xs text-[#8A7E70] font-semibold mb-1">
                    {item.category} · {item.dietaryType} ·{' '}
                    <span className="text-[#166534]">
                      {item.freshnessLabel}
                      {item.freshnessConfidence > 0
                        ? ` (${Math.round(item.freshnessConfidence * 100)}%)`
                        : ''}
                    </span>
                  </p>
                  <h3 className="font-display text-xl text-[#201912] mb-1">{item.title}</h3>
                  <p className="text-sm text-[#3A2E22]/85 mb-3">
                    {item.donorName} · {item.location.address}
                  </p>
                  <div className="mt-auto pt-3 border-t border-[#8A7E70]/25 flex items-center justify-between text-xs">
                    <span className="font-mono-tabular font-semibold text-[#C1440E]">
                      {item.quantityKg} kg · {item.servings} servings
                    </span>
                    <CountdownText expiresAt={item.expiresAt} />
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. How the Mediator Works */}
      <section className="py-14 lg:py-16 bg-[#FBF4E8]">
        <div className="max-w-[1140px] mx-auto px-6">
          <div className="max-w-2xl mb-8">
            <p className="text-sm font-bold text-[#C1440E] mb-1">How It Works</p>
            <h2 className="font-display text-3xl text-[#201912]">
              Automated Matching From Kitchen to Shelter
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {MEDIATOR_STEPS.map((item) => (
              <div
                key={item.step}
                className="bg-[#FFFBF4] border border-[#8A7E70]/35 rounded-md p-6"
              >
                <p className="font-mono-tabular text-sm font-bold text-[#C1440E] mb-1">
                  {item.step}.
                </p>
                <h3 className="font-display text-2xl text-[#201912] mb-2">{item.title}</h3>
                <p className="text-sm text-[#3A2E22]/90 leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
