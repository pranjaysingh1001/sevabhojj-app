import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, LocateFixed, LogOut, Phone, RefreshCw, Truck } from 'lucide-react';
import type { EnrichedMatch, PublicUser } from '../../database/schema';
import { api } from '../lib/api';
import { CountdownText } from '../components/CountdownText';
import { LeafletMap, type MapMarkerPoint } from '../components/LeafletMap';
import { RoleOnboardingForm } from '../components/RoleOnboardingForm';

interface VolunteerPortalProps {
  volunteerUser: PublicUser | null;
  onAuthenticated: (user: PublicUser) => void;
  onProfileUpdated: (user: PublicUser) => void;
  onSignOut: () => void;
  onDataChanged: () => void;
}

const TASK_STAGE_LABEL: Record<EnrichedMatch['status'], { label: string; color: string }> = {
  proposed: { label: 'Pending NGO', color: 'text-[#8A7E70]' },
  ngo_accepted: { label: 'Ready for Pickup Acceptance', color: 'text-[#C1440E]' },
  volunteer_assigned: { label: 'En Route to Donor Kitchen', color: 'text-[#B45309]' },
  picked_up: { label: 'Collected · Deliver to Recipient', color: 'text-[#B45309]' },
  delivered: { label: 'Delivered Successfully', color: 'text-[#166534]' },
  rejected: { label: 'Cancelled', color: 'text-[#8A7E70]' },
};

export function VolunteerPortal({
  volunteerUser,
  onAuthenticated,
  onProfileUpdated,
  onSignOut,
  onDataChanged,
}: VolunteerPortalProps) {
  const [tasks, setTasks] = useState<EnrichedMatch[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [safetyChecks, setSafetyChecks] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    if (!volunteerUser) return;
    setLoading(true);
    try {
      const res = await api.getVolunteerTasks();
      setTasks(res.tasks);
      onProfileUpdated(res.volunteer);
      setSelectedTaskId((prev) => {
        if (prev && res.tasks.some((t) => t.id === prev)) return prev;
        return res.tasks[0]?.id ?? null;
      });
    } catch {
      // ignore if signed out
    } finally {
      setLoading(false);
    }
  }, [volunteerUser, onProfileUpdated]);

  useEffect(() => {
    if (volunteerUser) {
      loadTasks();
    } else {
      setTasks([]);
    }
  }, [volunteerUser?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!volunteerUser) {
    return (
      <section className="py-12 lg:py-16 bg-[#FBF4E8]">
        <div className="max-w-[1140px] mx-auto px-6">
          <div className="max-w-3xl mx-auto mb-6">
            <p className="text-sm font-bold text-[#C1440E] mb-1">Volunteer Pickup &amp; Delivery</p>
            <h1 className="font-display text-3xl sm:text-4xl text-[#201912]">
              Volunteer Registration &amp; Sign In
            </h1>
            <p className="text-sm text-[#3A2E22]/85 mt-1">
              Join as a local food rescue courier. Whenever an NGO accepts a donor’s surplus meal,
              SevaBhojj automatically dispatches the closest available volunteer with mapped
              pickup-to-dropoff coordinates.
            </p>
          </div>
          <RoleOnboardingForm
            role="volunteer"
            title="Set Up Your Volunteer Profile"
            subtitle="Set your starting area on the map so nearby accepted pickups can be routed to you."
            onSuccess={onAuthenticated}
          />
        </div>
      </section>
    );
  }

  const activeTask = tasks.find((t) => t.id === selectedTaskId) ?? tasks[0] ?? null;

  const handleToggleAvailability = async () => {
    setError(null);
    setNotice(null);
    try {
      const res = await api.updateVolunteerAvailability({
        isAvailable: !volunteerUser.isAvailable,
      });
      setTasks(res.tasks);
      onProfileUpdated(res.volunteer);
      setNotice(
        res.volunteer.isAvailable
          ? 'You are now Online for nearby food pickups.'
          : 'You are now Offline.'
      );
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update availability.');
    }
  };

  const handleMoveLocation = async (lat: number, lng: number) => {
    setError(null);
    try {
      const res = await api.updateVolunteerAvailability({
        isAvailable: volunteerUser.isAvailable,
        lat,
        lng,
      });
      setTasks(res.tasks);
      onProfileUpdated(res.volunteer);
      setNotice(`Updated volunteer GPS pin to ${lat.toFixed(4)}, ${lng.toFixed(4)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update GPS pin.');
    }
  };

  const handleUseBrowserGps = () => {
    if (!navigator.geolocation) {
      setError('Browser geolocation is unavailable; click the map to move your volunteer pin.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        handleMoveLocation(
          Number(pos.coords.latitude.toFixed(4)),
          Number(pos.coords.longitude.toFixed(4))
        );
      },
      () => {
        setError('Location permission declined. Click anywhere on the map to set your position.');
      }
    );
  };

  const handleAdvanceStatus = async (
    task: EnrichedMatch,
    nextStatus: 'volunteer_assigned' | 'picked_up' | 'delivered'
  ) => {
    setError(null);
    setNotice(null);
    if (nextStatus === 'picked_up' && !safetyChecks[task.id]) {
      setError('Confirm packaging integrity and safe food temperature before marking collected.');
      return;
    }

    setUpdatingId(task.id);
    try {
      await api.updateVolunteerTaskStatus(task.id, nextStatus, Boolean(safetyChecks[task.id]));
      setNotice(
        nextStatus === 'volunteer_assigned'
          ? 'Pickup accepted! Head to the donor location shown on the map.'
          : nextStatus === 'picked_up'
            ? 'Food marked as collected. Deliver safely to the recipient shelter.'
            : 'Delivery completed! Platform rescue counters and logs have been updated.'
      );
      await loadTasks();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update delivery status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const markers: MapMarkerPoint[] = [
    {
      lat: volunteerUser.location.lat,
      lng: volunteerUser.location.lng,
      label: `${volunteerUser.name} (You)`,
      detail: volunteerUser.isAvailable ? 'Online Volunteer' : 'Offline',
      kind: 'volunteer',
    },
  ];
  const routePoints: Array<[number, number]> = [];

  if (activeTask) {
    markers.push(
      {
        lat: activeTask.listing.location.lat,
        lng: activeTask.listing.location.lng,
        label: `Pickup: ${activeTask.listing.donorName}`,
        detail: activeTask.listing.location.address,
        kind: 'donor',
      },
      {
        lat: activeTask.ngoLocation.lat,
        lng: activeTask.ngoLocation.lng,
        label: `Drop-off: ${activeTask.ngoName}`,
        detail: activeTask.ngoAddress,
        kind: 'ngo',
      }
    );
    routePoints.push(
      [volunteerUser.location.lat, volunteerUser.location.lng],
      [activeTask.listing.location.lat, activeTask.listing.location.lng],
      [activeTask.ngoLocation.lat, activeTask.ngoLocation.lng]
    );
  }

  return (
    <section className="py-10 lg:py-12 bg-[#FBF4E8]">
      <div className="max-w-[1140px] mx-auto px-6">
        {/* Volunteer Header Bar */}
        <div className="bg-[#201912] text-[#FFFBF4] rounded-md p-6 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#E8A33D] mb-1">
              Volunteer Logistics ·{' '}
              <span className={volunteerUser.isAvailable ? 'text-[#86EFAC]' : 'text-[#FBF4E8]/70'}>
                {volunteerUser.isAvailable ? 'Online & Dispatchable' : 'Offline'}
              </span>
            </p>
            <h1 className="font-display text-3xl text-[#FFFBF4]">{volunteerUser.name}</h1>
            <p className="text-sm text-[#FBF4E8]/80 mt-0.5">
              {volunteerUser.location.address} · {volunteerUser.phone}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 self-start sm:self-center">
            <button
              type="button"
              onClick={handleToggleAvailability}
              className={`px-4 py-2 rounded text-xs font-semibold cursor-pointer whitespace-nowrap ${
                volunteerUser.isAvailable
                  ? 'bg-[#166534] text-[#FFFBF4] hover:bg-[#15803D]'
                  : 'bg-[#C1440E] text-[#FFFBF4] hover:bg-[#E05E22]'
              }`}
            >
              {volunteerUser.isAvailable ? 'Go Offline' : 'Go Online'}
            </button>
            <button
              type="button"
              onClick={loadTasks}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-[#8A7E70]/60 text-xs font-semibold text-[#FFFBF4] hover:bg-[#3A2E22] cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Refresh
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

        {notice && (
          <p role="status" className="mb-5 text-sm font-semibold text-[#166534]">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="mb-5 text-sm font-semibold text-[#B91C1C]">
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Assigned Delivery Queue */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-2xl text-[#201912]">Pickup &amp; Delivery Queue</h2>
              <span className="font-mono-tabular text-xs font-semibold text-[#8A7E70]">
                {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}
              </span>
            </div>

            {loading ? (
              <p className="text-sm text-[#8A7E70]">Checking assigned pickups...</p>
            ) : tasks.length === 0 ? (
              <div
                data-testid="empty-volunteer-tasks"
                className="bg-[#FFFBF4] border border-[#8A7E70]/40 rounded-md p-6"
              >
                <p className="font-display text-xl text-[#201912] mb-1">No Pickups Assigned Yet</p>
                <p className="text-sm text-[#3A2E22]/85">
                  Keep your status Online. As soon as an NGO accepts a nearby surplus food match,
                  the pickup-to-dropoff route will be assigned to you automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {tasks.map((task) => {
                  const stage = TASK_STAGE_LABEL[task.status] || {
                    label: task.status,
                    color: 'text-[#3A2E22]',
                  };
                  const isSelected = activeTask?.id === task.id;
                  return (
                    <article
                      key={task.id}
                      data-testid="volunteer-task-card"
                      onClick={() => setSelectedTaskId(task.id)}
                      className={`bg-[#FFFBF4] border rounded-md p-4 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[#C1440E] shadow-[0_2px_10px_rgba(193,68,14,0.14)]'
                          : 'border-[#8A7E70]/45'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className={`text-xs font-bold ${stage.color}`}>{stage.label}</span>
                        <span className="font-mono-tabular text-xs font-semibold text-[#8A7E70]">
                          {task.donorToNgoKm} km route
                        </span>
                      </div>

                      <h3 className="font-display text-xl text-[#201912]">{task.listing.title}</h3>
                      <p className="text-xs text-[#C1440E] font-mono-tabular font-semibold mt-0.5">
                        {task.listing.quantityKg} kg · {task.listing.servings} servings ·{' '}
                        {task.listing.dietaryType}
                      </p>

                      <div className="mt-3 space-y-1.5 text-xs text-[#3A2E22]">
                        <p>
                          <span className="font-semibold text-[#201912]">1. Pickup:</span>{' '}
                          {task.listing.donorName} — {task.listing.location.address}
                        </p>
                        <p className="text-[#8A7E70] flex items-center gap-1">
                          <Phone className="w-3 h-3" aria-hidden="true" />
                          {task.listing.donorPhone}
                        </p>
                        <p className="pt-1">
                          <span className="font-semibold text-[#201912]">2. Deliver:</span>{' '}
                          {task.ngoName} — {task.ngoAddress}
                        </p>
                        <p className="text-[#8A7E70] flex items-center gap-1">
                          <Phone className="w-3 h-3" aria-hidden="true" />
                          {task.ngoPhone}
                        </p>
                      </div>

                      <div className="mt-2.5">
                        <CountdownText expiresAt={task.listing.expiresAt} />
                      </div>

                      {/* Sequential Handover Controls */}
                      <div className="mt-4 pt-3 border-t border-[#8A7E70]/25" onClick={(e) => e.stopPropagation()}>
                        {task.status === 'ngo_accepted' && (
                          <button
                            type="button"
                            disabled={updatingId === task.id}
                            onClick={() => handleAdvanceStatus(task, 'volunteer_assigned')}
                            data-testid="volunteer-accept-btn"
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-[#C1440E] text-[#FFFBF4] text-xs font-semibold hover:bg-[#E05E22] disabled:opacity-50 cursor-pointer"
                          >
                            <Truck className="w-4 h-4" aria-hidden="true" />
                            Accept Pickup Assignment
                          </button>
                        )}

                        {task.status === 'volunteer_assigned' && (
                          <div className="space-y-3">
                            <label className="flex items-start gap-2 text-xs text-[#201912] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(safetyChecks[task.id])}
                                onChange={(e) =>
                                  setSafetyChecks((prev) => ({
                                    ...prev,
                                    [task.id]: e.target.checked,
                                  }))
                                }
                                data-testid="pickup-safety-checkbox"
                                className="mt-0.5 accent-[#C1440E]"
                              />
                              <span>
                                I inspected the containers, confirmed safe temperature &amp; seal
                                integrity, and verified food is within its safe expiry window.
                              </span>
                            </label>
                            <button
                              type="button"
                              disabled={updatingId === task.id || !safetyChecks[task.id]}
                              onClick={() => handleAdvanceStatus(task, 'picked_up')}
                              data-testid="volunteer-pickup-btn"
                              className="w-full px-4 py-2.5 rounded bg-[#201912] text-[#FFFBF4] text-xs font-semibold hover:bg-[#3A2E22] disabled:opacity-50 cursor-pointer"
                            >
                              Confirm Food Collected
                            </button>
                          </div>
                        )}

                        {task.status === 'picked_up' && (
                          <button
                            type="button"
                            disabled={updatingId === task.id}
                            onClick={() => handleAdvanceStatus(task, 'delivered')}
                            data-testid="volunteer-deliver-btn"
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-[#166534] text-[#FFFBF4] text-xs font-semibold hover:bg-[#15803D] disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                            Confirm Delivered to Recipient
                          </button>
                        )}

                        {task.status === 'delivered' && (
                          <p className="text-xs font-semibold text-[#166534] flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                            Handover complete — rescued meals recorded.
                          </p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Interactive Route & GPS Map */}
          <div className="lg:col-span-7 bg-[#FFFBF4] border border-[#8A7E70]/45 rounded-md p-5 shadow-[0_2px_10px_rgba(32,25,18,0.08)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-2xl text-[#201912]">Live Rescue Route Map</h2>
                <p className="text-xs text-[#8A7E70]">
                  Mustard = Volunteer · Ember = Donor Pickup · Green = Recipient Drop-off. Click map
                  to update your GPS position.
                </p>
              </div>
              <button
                type="button"
                onClick={handleUseBrowserGps}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C1440E] hover:text-[#E05E22] cursor-pointer whitespace-nowrap self-start sm:self-center"
              >
                <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                Update My GPS
              </button>
            </div>

            <LeafletMap
              center={{ lat: volunteerUser.location.lat, lng: volunteerUser.location.lng }}
              zoom={12}
              heightClass="h-[420px]"
              ariaLabel="Volunteer pickup to NGO delivery route map"
              markers={markers}
              routePoints={routePoints.length >= 2 ? routePoints : undefined}
              onSelectLocation={handleMoveLocation}
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A7E70] font-mono-tabular">
              <span>
                Your GPS: {volunteerUser.location.lat.toFixed(4)},{' '}
                {volunteerUser.location.lng.toFixed(4)}
              </span>
              {activeTask && (
                <span>
                  Volunteer → Donor: {activeTask.volunteerToDonorKm} km · Donor → Recipient:{' '}
                  {activeTask.donorToNgoKm} km
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
