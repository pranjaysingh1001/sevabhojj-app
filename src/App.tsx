import { useCallback, useEffect, useState } from 'react';
import type { PublicUser, RealtimeEvent, UserRole } from '../database/schema';
import { api, getAuthToken, setAuthToken, type SummaryResponse } from './lib/api';
import { Header, type ActivePage } from './components/Header';
import { LandingPage } from './pages/LandingPage';
import { GiveFoodPortal } from './pages/GiveFoodPortal';
import { FindFoodPortal } from './pages/FindFoodPortal';
import { VolunteerPortal } from './pages/VolunteerPortal';
import { AnalyticsPage } from './pages/AnalyticsPage';

interface RoleSession {
  user: PublicUser;
  token: string;
}

const PAGE_TO_ROLE: Partial<Record<ActivePage, UserRole>> = {
  give: 'donor',
  find: 'ngo',
  volunteer: 'volunteer',
};

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>('home');
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [sessionsByRole, setSessionsByRole] = useState<Partial<Record<UserRole, RoleSession>>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    try {
      const data = await api.getSummary();
      setSummary(data);
    } catch (err) {
      console.error('Failed to load platform summary:', err);
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  // Synchronize active in-memory Bearer token whenever the user switches portals
  const handleSelectPage = useCallback(
    (page: ActivePage) => {
      const roleForPage = PAGE_TO_ROLE[page];
      if (roleForPage) {
        const existingSession = sessionsByRole[roleForPage];
        setAuthToken(existingSession?.token ?? null);
      }
      setActivePage(page);
    },
    [sessionsByRole]
  );

  // Subscribe to Server-Sent Events for real-time mediator updates
  useEffect(() => {
    const source = new EventSource('/api/events');
    const handleEvent = (raw: MessageEvent) => {
      try {
        const evt = JSON.parse(raw.data) as RealtimeEvent;
        if (evt.message) {
          setToastMessage(evt.message);
        }
        loadSummary();
      } catch {
        // ignore keep-alive comments or malformed payloads
      }
    };

    source.addEventListener('new_match_alert', handleEvent);
    source.addEventListener('pickup_request', handleEvent);
    source.addEventListener('listing_status_updated', handleEvent);
    source.addEventListener('expiry_warning', handleEvent);

    return () => {
      source.close();
    };
  }, [loadSummary]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 5500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const handleRoleAuthenticated = useCallback(
    (role: UserRole, user: PublicUser) => {
      const token = getAuthToken();
      if (token) {
        setSessionsByRole((prev) => ({ ...prev, [role]: { user, token } }));
      }
      loadSummary();
    },
    [loadSummary]
  );

  const handleRoleProfileUpdated = useCallback((role: UserRole, user: PublicUser) => {
    setSessionsByRole((prev) => {
      const existing = prev[role];
      if (!existing) return prev;
      return { ...prev, [role]: { ...existing, user } };
    });
  }, []);

  const handleRoleSignOut = useCallback((role: UserRole) => {
    setSessionsByRole((prev) => {
      const next = { ...prev };
      delete next[role];
      return next;
    });
    setAuthToken(null);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF4E8] text-[#3A2E22]">
      <Header activePage={activePage} onSelectPage={handleSelectPage} />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#201912] text-[#FFFBF4] border border-[#E8A33D]/60 rounded-md px-4 py-3 shadow-lg text-xs"
        >
          <p className="font-semibold text-[#E8A33D] mb-0.5">Live Mediator Update</p>
          <p className="text-[#FBF4E8]/95 leading-snug">{toastMessage}</p>
        </div>
      )}

      <main className="flex-1">
        {activePage === 'home' && (
          <LandingPage
            summary={summary}
            loading={loadingSummary}
            onSelectPage={handleSelectPage}
          />
        )}

        {activePage === 'give' && (
          <GiveFoodPortal
            donorUser={sessionsByRole.donor?.user ?? null}
            onAuthenticated={(user) => handleRoleAuthenticated('donor', user)}
            onSignOut={() => handleRoleSignOut('donor')}
            onDataChanged={loadSummary}
          />
        )}

        {activePage === 'find' && (
          <FindFoodPortal
            ngoUser={sessionsByRole.ngo?.user ?? null}
            activeListingsCount={summary?.kpis.activeListingsCount ?? 0}
            onAuthenticated={(user) => handleRoleAuthenticated('ngo', user)}
            onProfileUpdated={(user) => handleRoleProfileUpdated('ngo', user)}
            onSignOut={() => handleRoleSignOut('ngo')}
            onDataChanged={loadSummary}
          />
        )}

        {activePage === 'volunteer' && (
          <VolunteerPortal
            volunteerUser={sessionsByRole.volunteer?.user ?? null}
            onAuthenticated={(user) => handleRoleAuthenticated('volunteer', user)}
            onProfileUpdated={(user) => handleRoleProfileUpdated('volunteer', user)}
            onSignOut={() => handleRoleSignOut('volunteer')}
            onDataChanged={loadSummary}
          />
        )}

        {activePage === 'analytics' && <AnalyticsPage />}
      </main>

      <footer className="bg-[#201912] text-[#FBF4E8]/80 border-t border-[#3A2E22] py-10">
        <div className="max-w-[1140px] mx-auto px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div>
            <p className="font-display text-lg text-[#E8A33D] tracking-wide">SevaBhojj</p>
            <p className="mt-1 text-[#FBF4E8]/70">
              AI-assisted community food redistribution mediator connecting surplus meals with
              nearby NGOs, shelters, and volunteers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-semibold">
            <button
              type="button"
              onClick={() => handleSelectPage('give')}
              className="hover:text-[#FFFBF4] cursor-pointer"
            >
              Give Food
            </button>
            <button
              type="button"
              onClick={() => handleSelectPage('find')}
              className="hover:text-[#FFFBF4] cursor-pointer"
            >
              Find Food
            </button>
            <button
              type="button"
              onClick={() => handleSelectPage('volunteer')}
              className="hover:text-[#FFFBF4] cursor-pointer"
            >
              Volunteer
            </button>
            <button
              type="button"
              onClick={() => handleSelectPage('analytics')}
              className="hover:text-[#FFFBF4] cursor-pointer"
            >
              Analytics
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
