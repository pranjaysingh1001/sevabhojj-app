import { useCallback, useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { EvaluationResponse } from '../../database/schema';
import { api } from '../lib/api';

export function AnalyticsPage() {
  const [evaluation, setEvaluation] = useState<EvaluationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [eventCount, setEventCount] = useState(80);
  const [error, setError] = useState<string | null>(null);

  const loadLiveMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getEvaluation();
      setEvaluation(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLiveMetrics();
  }, [loadLiveMetrics]);

  const handleRunSimulation = async () => {
    setSimulating(true);
    setError(null);
    try {
      const res = await api.getEvaluation({
        runSimulation: true,
        events: eventCount,
        seed: 20261125 + eventCount,
      });
      setEvaluation(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setSimulating(false);
    }
  };

  const kpis = evaluation?.kpis;
  const simulation = evaluation?.simulation;

  const distanceLatencyData = simulation
    ? [
        {
          metric: 'Avg Distance (km)',
          'AI Weighted Matching': simulation.comparison[0]?.avgRoutingDistanceKm ?? 0,
          'FCFS Baseline': simulation.comparison[1]?.avgRoutingDistanceKm ?? 0,
        },
        {
          metric: 'Match Latency (min)',
          'AI Weighted Matching': simulation.comparison[0]?.avgMatchLatencyMin ?? 0,
          'FCFS Baseline': simulation.comparison[1]?.avgMatchLatencyMin ?? 0,
        },
      ]
    : [];

  const rescueLossData = simulation
    ? [
        {
          metric: 'Rescue Rate (%)',
          'AI Weighted Matching': simulation.comparison[0]?.successfulRescueRatePct ?? 0,
          'FCFS Baseline': simulation.comparison[1]?.successfulRescueRatePct ?? 0,
        },
        {
          metric: 'Expiry Loss (%)',
          'AI Weighted Matching': simulation.comparison[0]?.expiryLossRatePct ?? 0,
          'FCFS Baseline': simulation.comparison[1]?.expiryLossRatePct ?? 0,
        },
      ]
    : [];

  return (
    <section className="py-10 lg:py-12 bg-[#FBF4E8]">
      <div className="max-w-[1140px] mx-auto px-6 space-y-10">
        {/* Header */}
        <div>
          <p className="text-sm font-bold text-[#C1440E] mb-1">Live Platform Metrics</p>
          <h1 className="font-display text-3xl sm:text-4xl text-[#201912]">
            Community Rescue Impact &amp; Algorithm Evaluation
          </h1>
          <p className="text-sm text-[#3A2E22]/85 mt-1 max-w-2xl">
            Every live metric below is calculated directly from real user registrations, surplus
            food donations, and completed deliveries—starting cleanly at zero with no pre-filled
            records.
          </p>
        </div>

        {error && (
          <p role="alert" className="text-sm font-semibold text-[#B91C1C]">
            {error}
          </p>
        )}

        {/* 1. Live User-Driven KPIs */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-[#FFFBF4] border border-[#8A7E70]/45 rounded-md p-5">
              <p className="text-xs font-semibold text-[#8A7E70]">Total Food Rescued</p>
              <p
                data-testid="kpi-total-kg"
                className="font-mono-tabular text-3xl font-bold text-[#201912] mt-1"
              >
                {loading || !kpis ? '—' : `${kpis.totalKgRescued} kg`}
              </p>
              <p className="text-xs text-[#3A2E22]/80 mt-1">Confirmed delivered surplus</p>
            </div>

            <div className="bg-[#FFFBF4] border border-[#8A7E70]/45 rounded-md p-5">
              <p className="text-xs font-semibold text-[#8A7E70]">Meals Delivered</p>
              <p
                data-testid="kpi-total-meals"
                className="font-mono-tabular text-3xl font-bold text-[#C1440E] mt-1"
              >
                {loading || !kpis ? '—' : `${kpis.totalMealsDelivered}`}
              </p>
              <p className="text-xs text-[#3A2E22]/80 mt-1">Servings reaching recipients</p>
            </div>

            <div className="bg-[#FFFBF4] border border-[#8A7E70]/45 rounded-md p-5">
              <p className="text-xs font-semibold text-[#8A7E70]">Active Surplus Batches</p>
              <p className="font-mono-tabular text-3xl font-bold text-[#201912] mt-1">
                {loading || !kpis ? '—' : `${kpis.activeListingsCount}`}
              </p>
              <p className="text-xs text-[#3A2E22]/80 mt-1">Open or currently in transit</p>
            </div>

            <div className="bg-[#FFFBF4] border border-[#8A7E70]/45 rounded-md p-5">
              <p className="text-xs font-semibold text-[#8A7E70]">Completed Deliveries</p>
              <p className="font-mono-tabular text-3xl font-bold text-[#166534] mt-1">
                {loading || !kpis ? '—' : `${kpis.deliveredRescuesCount}`}
              </p>
              <p className="text-xs text-[#3A2E22]/80 mt-1">
                Rescue rate:{' '}
                <span className="font-mono-tabular font-semibold">
                  {kpis?.activeRescueRatePct !== null && kpis?.activeRescueRatePct !== undefined
                    ? `${kpis.activeRescueRatePct}%`
                    : '—'}
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-[#FFFBF4] border border-[#8A7E70]/35 rounded-md p-4">
              <p className="text-xs text-[#8A7E70]">Registered Donors</p>
              <p className="font-mono-tabular text-2xl font-bold text-[#201912] mt-0.5">
                {kpis?.registeredDonorsCount ?? 0}
              </p>
            </div>
            <div className="bg-[#FFFBF4] border border-[#8A7E70]/35 rounded-md p-4">
              <p className="text-xs text-[#8A7E70]">Registered NGOs / Recipients</p>
              <p className="font-mono-tabular text-2xl font-bold text-[#201912] mt-0.5">
                {kpis?.registeredRecipientsCount ?? 0}
              </p>
            </div>
            <div className="bg-[#FFFBF4] border border-[#8A7E70]/35 rounded-md p-4">
              <p className="text-xs text-[#8A7E70]">Registered Volunteers</p>
              <p className="font-mono-tabular text-2xl font-bold text-[#201912] mt-0.5">
                {kpis?.registeredVolunteersCount ?? 0}
              </p>
            </div>
            <div className="bg-[#FFFBF4] border border-[#8A7E70]/35 rounded-md p-4">
              <p className="text-xs text-[#8A7E70]">Avg Collection Latency</p>
              <p className="font-mono-tabular text-2xl font-bold text-[#201912] mt-0.5">
                {kpis?.avgCollectionLatencyMin !== null &&
                kpis?.avgCollectionLatencyMin !== undefined
                  ? `${kpis.avgCollectionLatencyMin} min`
                  : '—'}
              </p>
            </div>
          </div>
        </div>

        {/* 2. On-Demand AI vs. FCFS Matching Benchmark */}
        <div className="bg-[#FFFBF4] border border-[#8A7E70]/45 rounded-md p-6 shadow-[0_2px_10px_rgba(32,25,18,0.08)]">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#8A7E70]/25">
            <div>
              <p className="text-xs font-bold text-[#C1440E] mb-1">
                On-Demand ML Algorithm Benchmark (Separate From Live User Counters)
              </p>
              <h2 className="font-display text-2xl sm:text-3xl text-[#201912]">
                AI Weighted Matching vs. First-Come-First-Served (FCFS)
              </h2>
              <p className="text-sm text-[#3A2E22]/85 mt-1 max-w-2xl">
                Run a deterministic simulation from <code className="font-mono-tabular text-xs">/ml-engine/fcfsEvaluator.ts</code> to compare multi-factor Haversine weighted matching against a naive FCFS baseline.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <label htmlFor="sim-events" className="text-xs font-semibold text-[#201912]">
                Events
              </label>
              <select
                id="sim-events"
                value={eventCount}
                onChange={(e) => setEventCount(Number(e.target.value))}
                className="px-3 py-2 rounded bg-white border border-[#8A7E70]/45 text-xs font-mono-tabular text-[#201912]"
              >
                <option value={50}>50</option>
                <option value={80}>80</option>
                <option value={100}>100</option>
              </select>
              <button
                type="button"
                disabled={simulating}
                onClick={handleRunSimulation}
                data-testid="run-benchmark-btn"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[#C1440E] text-[#FFFBF4] text-xs font-semibold hover:bg-[#E05E22] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                {simulating ? 'Running Benchmark...' : 'Run Benchmark Simulation'}
              </button>
            </div>
          </div>

          {!simulation ? (
            <div className="pt-6 text-sm text-[#3A2E22]/85">
              Click <strong>Run Benchmark Simulation</strong> above to evaluate AI Weighted
              Matching against the FCFS control baseline across {eventCount} synthetic rescue
              events without altering your live community database.
            </div>
          ) : (
            <div className="pt-6 space-y-6" data-testid="benchmark-results">
              {/* Improvement Highlights */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded bg-[#FBF4E8] border border-[#8A7E70]/35">
                  <p className="text-xs text-[#8A7E70]">Routing Distance Reduction</p>
                  <p className="font-mono-tabular text-2xl font-bold text-[#166534]">
                    -{simulation.improvements.distanceReductionPct}%
                  </p>
                </div>
                <div className="p-4 rounded bg-[#FBF4E8] border border-[#8A7E70]/35">
                  <p className="text-xs text-[#8A7E70]">Match Latency Reduction</p>
                  <p className="font-mono-tabular text-2xl font-bold text-[#166534]">
                    -{simulation.improvements.latencyReductionPct}%
                  </p>
                </div>
                <div className="p-4 rounded bg-[#FBF4E8] border border-[#8A7E70]/35">
                  <p className="text-xs text-[#8A7E70]">Rescue Rate Gain vs. FCFS</p>
                  <p className="font-mono-tabular text-2xl font-bold text-[#C1440E]">
                    +{simulation.improvements.rescueRateGainPct} pts
                  </p>
                </div>
              </div>

              {/* Charts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-4 rounded bg-[#FBF4E8] border border-[#8A7E70]/30">
                  <h3 className="font-display text-lg text-[#201912] mb-3">
                    Distance &amp; Latency (Lower Is Better)
                  </h3>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={distanceLatencyData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#8A7E70" strokeOpacity={0.25} />
                        <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#3A2E22' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#3A2E22' }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="AI Weighted Matching" fill="#C1440E" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                        <Bar dataKey="FCFS Baseline" fill="#8A7E70" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="p-4 rounded bg-[#FBF4E8] border border-[#8A7E70]/30">
                  <h3 className="font-display text-lg text-[#201912] mb-3">
                    Rescue Success vs. Expiry Loss (%)
                  </h3>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={rescueLossData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#8A7E70" strokeOpacity={0.25} />
                        <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#3A2E22' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#3A2E22' }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="AI Weighted Matching" fill="#166534" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                        <Bar dataKey="FCFS Baseline" fill="#8A7E70" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Quantitative Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#8A7E70]/40 text-xs text-[#8A7E70]">
                      <th className="py-2.5 pr-4 font-semibold">Strategy ({simulation.simulatedEvents} Events)</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Avg Distance</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Match Latency</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Expiry Loss</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Rescue Rate</th>
                      <th className="py-2.5 pl-3 font-semibold text-right">Dietary Compliance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {simulation.comparison.map((row) => (
                      <tr key={row.strategy} className="border-b border-[#8A7E70]/20">
                        <td className="py-3 pr-4 font-semibold text-[#201912]">{row.strategy}</td>
                        <td className="py-3 px-3 text-right font-mono-tabular">
                          {row.avgRoutingDistanceKm} km
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular">
                          {row.avgMatchLatencyMin} min
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular">
                          {row.expiryLossRatePct}%
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-[#166534]">
                          {row.successfulRescueRatePct}%
                        </td>
                        <td className="py-3 pl-3 text-right font-mono-tabular">
                          {row.dietaryCompliancePct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* 3. Modular Codebase Architecture Reference */}
        {evaluation?.mlModels && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#FFFBF4] border border-[#8A7E70]/40 rounded-md p-5">
              <p className="text-xs font-bold text-[#C1440E] mb-1">ML Engine · /ml-engine/</p>
              <h3 className="font-display text-xl text-[#201912] mb-1">
                {evaluation.mlModels.lstmForecast.name}
              </h3>
              <p className="text-sm text-[#3A2E22]/85">
                {evaluation.mlModels.lstmForecast.architecture}. Combined with Haversine geospatial
                constraint filtering and multi-factor weighted scoring.
              </p>
            </div>
            <div className="bg-[#FFFBF4] border border-[#8A7E70]/40 rounded-md p-5">
              <p className="text-xs font-bold text-[#166534] mb-1">AI Service · /ai-service/</p>
              <h3 className="font-display text-xl text-[#201912] mb-1">
                {evaluation.mlModels.visionScreening.name}
              </h3>
              <p className="text-sm text-[#3A2E22]/85">
                {evaluation.mlModels.visionScreening.architecture} with a mandatory{' '}
                <span className="font-mono-tabular font-semibold">
                  {Math.round(evaluation.mlModels.visionScreening.safetyThreshold * 100)}%
                </span>{' '}
                safety confidence threshold to block spoiled batches before listing.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
