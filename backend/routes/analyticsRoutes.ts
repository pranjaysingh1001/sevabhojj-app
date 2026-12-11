import { Router } from 'express';
import { db } from '../../database/db';
import { runFcfsVsWeightedBenchmark } from '../../ml-engine/fcfsEvaluator';
import { generate7DayForecast } from '../../ml-engine/forecastingModel';

export const analyticsRouter = Router();

/**
 * GET /api/analytics/summary
 * Public real-time totals derived strictly from user-submitted database records.
 */
analyticsRouter.get('/summary', (_req, res) => {
  res.json({
    kpis: db.computeLiveKpis(),
    recentListings: db
      .getEnrichedListings()
      .filter((l) => l.safetyVerified && l.status !== 'expired')
      .slice(0, 6),
  });
});

/**
 * GET /api/analytics/forecast
 * Computes a 7-day forecast strictly from real historical logs captured on the platform.
 */
analyticsRouter.get('/forecast', (_req, res) => {
  const forecast = generate7DayForecast(db.getHistoricalLogs());
  res.json(forecast);
});

/**
 * GET /api/analytics/evaluation
 * Returns real live KPIs plus optional on-demand AI Weighted Matching vs. FCFS simulation
 * when ?runSimulation=1 is requested by the user.
 */
analyticsRouter.get('/evaluation', (req, res) => {
  const runSim = req.query.runSimulation === '1';
  let simulation = null;

  if (runSim) {
    const events = Number(req.query.events || 80);
    const seed = Number(req.query.seed || 20261125);
    const safeEvents = Number.isFinite(events) ? Math.min(200, Math.max(50, events)) : 80;
    const safeSeed = Number.isFinite(seed) ? Math.floor(seed) : 20261125;
    simulation = runFcfsVsWeightedBenchmark(safeEvents, safeSeed);
  }

  res.json({
    kpis: db.computeLiveKpis(),
    simulation,
    mlModels: {
      lstmForecast: {
        name: 'LSTM-v1 Surplus & Demand Forecaster',
        architecture: 'LSTM(64) → Dropout(0.2) → LSTM(32) → Dense(1)',
        lookbackDays: 14,
      },
      visionScreening: {
        name: 'Food Safety Visual Screening Service',
        architecture: 'Multimodal Vision Freshness & Packaging Integrity Classifier',
        safetyThreshold: 0.7,
      },
    },
  });
});
