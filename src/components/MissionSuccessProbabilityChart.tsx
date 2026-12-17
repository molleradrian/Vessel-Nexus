import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { HealthData } from './SystemHealthMonitor';
import { LogEvent } from './SystemEventLog';

export type ProbabilityViewMode = 'trajectory' | 'live';
export type ScenarioProfile = 'nominal' | 'interference' | 'boost';

export interface MissionSuccessProbabilityChartProps {
  health: HealthData | null;
  completedActionsCount: number;
  totalActionsCount: number;
  completedMilestonesCount: number;
  autoCycleOps: boolean;
  cycleCount: number;
  eventLogsCount: number;
  onAddLog?: (type: LogEvent['type'], message: string, code?: string) => void;
}

interface TrajectoryPoint {
  stage: string;
  windowLabel: string;
  probability: number;
  baseline: number;
  confidenceLow: number;
  confidenceHigh: number;
  confidenceRange: [number, number];
  driver: string;
}

interface LiveTelemetryPoint {
  timestamp: string;
  probability: number;
  baseline: number;
  signalIntegrity: number;
  confidenceLow: number;
  confidenceHigh: number;
  confidenceRange: [number, number];
  cpuLoad: number;
  latencyMs: number;
}

interface TooltipPayloadEntry {
  dataKey?: string;
  payload?: TrajectoryPoint | LiveTelemetryPoint;
}

interface ProbabilityTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
  mode: ProbabilityViewMode;
}

const SCENARIO_PROFILES: Record<
  ScenarioProfile,
  {
    label: string;
    modifier: number;
    uncertaintySpread: number;
    description: string;
  }
> = {
  nominal: {
    label: 'Nominal Vector',
    modifier: 0,
    uncertaintySpread: 3.4,
    description: 'Standard interplanetary transfer and regolith penetration envelope',
  },
  interference: {
    label: 'Solar Interference',
    modifier: -6.8,
    uncertaintySpread: 6.2,
    description: 'Elevated heliospheric proton flux and Martian dust storm drag',
  },
  boost: {
    label: 'Resonance Boost',
    modifier: 4.1,
    uncertaintySpread: 2.1,
    description: 'Harmonic phase lock with synchronized terrestrial node feedback',
  },
};

const MISSION_PHASES = [
  {
    stage: 'T-0 Departure',
    windowLabel: 'Terrestrial Escape Window',
    baseProb: 94.2,
    riskFactor: 0.4,
    driver: 'Orbital staging & cryo seal integrity',
  },
  {
    stage: 'T+42d Transfer',
    windowLabel: 'Heliocentric Cruise I',
    baseProb: 91.5,
    riskFactor: 0.7,
    driver: 'Thermal equilibrium & solar array output',
  },
  {
    stage: 'T+84d Mid-Course',
    windowLabel: 'Deep-Space Trim Burn',
    baseProb: 89.4,
    riskFactor: 0.95,
    driver: 'Delta-V guidance precision & phonon drift',
  },
  {
    stage: 'T+126d Mars Orbit',
    windowLabel: 'Areocentric Capture',
    baseProb: 87.2,
    riskFactor: 1.15,
    driver: 'Capture burn timing & comms relay lock',
  },
  {
    stage: 'T+154d Aerobraking',
    windowLabel: 'Upper Atmosphere Entry',
    baseProb: 85.8,
    riskFactor: 1.3,
    driver: 'TPS thermal load & atmospheric density',
  },
  {
    stage: 'May 14 Drop',
    windowLabel: 'Utopia Planitia 4.2m Lock',
    baseProb: 88.6,
    riskFactor: 1.1,
    driver: 'Silica payload burial & prebiotic seeding',
  },
];

const clampProb = (val: number, min = 42, max = 99.4): number =>
  Number(Math.min(max, Math.max(min, val)).toFixed(1));

const computeTelemetryHealthScore = (health: HealthData | null): number => {
  if (!health) return 93.5;

  const cpuPenalty = Math.max(0, health.cpu.loadPercent - 45) * 0.22;
  const memPenalty = Math.max(0, health.memory.percent - 55) * 0.18;
  const latencyPenalty = Math.max(0, health.latency.currentMs - 35) * 0.06;
  const serverPenalty = health.server.online ? 0 : 18;

  return clampProb(98.2 - cpuPenalty - memPenalty - latencyPenalty - serverPenalty, 50, 99.5);
};

const formatClockTime = (date: Date): string =>
  date.toTimeString().slice(0, 8);

const ProbabilityTooltip: React.FC<ProbabilityTooltipProps> = ({
  active,
  payload,
  label,
  mode,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const delta = Number((point.probability - point.baseline).toFixed(1));
  const deltaSign = delta >= 0 ? '+' : '';

  if (mode === 'trajectory') {
    const tPoint = point as TrajectoryPoint;
    return (
      <div className="bg-[#090d11]/95 border border-[#1e293b] rounded-md px-3.5 py-2.5 shadow-xl text-xs min-w-[230px]">
        <div className="flex items-center justify-between gap-4 border-b border-[#1e293b] pb-1.5 mb-2">
          <span className="font-semibold text-slate-100">{tPoint.stage}</span>
          <span className="font-mono text-[11px] text-slate-400">{tPoint.windowLabel}</span>
        </div>
        <div className="space-y-1.5 font-mono tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-sans">Projected Success</span>
            <span className="text-emerald-400 font-semibold">{tPoint.probability.toFixed(1)}%</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-sans">Canon Baseline</span>
            <span className="text-slate-300">{tPoint.baseline.toFixed(1)}%</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-sans">95% Confidence Band</span>
            <span className="text-sky-400">
              {tPoint.confidenceLow.toFixed(1)}% – {tPoint.confidenceHigh.toFixed(1)}%
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400 font-sans">Variance vs Baseline</span>
            <span className={delta >= 0 ? 'text-emerald-400' : 'text-amber-400'}>
              {deltaSign}
              {delta.toFixed(1)}%
            </span>
          </div>
        </div>
        <p className="mt-2 pt-1.5 border-t border-[#1e293b]/80 text-[11px] text-slate-400 leading-snug">
          {tPoint.driver}
        </p>
      </div>
    );
  }

  const lPoint = point as LiveTelemetryPoint;
  return (
    <div className="bg-[#090d11]/95 border border-[#1e293b] rounded-md px-3.5 py-2.5 shadow-xl text-xs min-w-[230px]">
      <div className="flex items-center justify-between gap-4 border-b border-[#1e293b] pb-1.5 mb-2">
        <span className="font-semibold text-slate-100">Sample {label}</span>
        <span className="font-mono text-[11px] text-slate-400">Live Telemetry</span>
      </div>
      <div className="space-y-1.5 font-mono tabular-nums">
        <div className="flex items-center justify-between">
          <span className="text-slate-400 font-sans">Success Probability</span>
          <span className="text-emerald-400 font-semibold">{lPoint.probability.toFixed(1)}%</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400 font-sans">Signal Integrity</span>
          <span className="text-sky-400">{lPoint.signalIntegrity.toFixed(1)}%</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400 font-sans">95% Confidence Band</span>
          <span className="text-slate-300">
            {lPoint.confidenceLow.toFixed(1)}% – {lPoint.confidenceHigh.toFixed(1)}%
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400 font-sans">Node Load / RTT</span>
          <span className="text-slate-300">
            {lPoint.cpuLoad}% · {lPoint.latencyMs}ms
          </span>
        </div>
      </div>
    </div>
  );
};

export const MissionSuccessProbabilityChart: React.FC<MissionSuccessProbabilityChartProps> = ({
  health,
  completedActionsCount,
  totalActionsCount,
  completedMilestonesCount,
  autoCycleOps,
  cycleCount,
  eventLogsCount,
  onAddLog,
}) => {
  const [viewMode, setViewMode] = useState<ProbabilityViewMode>('trajectory');
  const [scenario, setScenario] = useState<ScenarioProfile>('nominal');
  const [isLiveStreaming, setIsLiveStreaming] = useState<boolean>(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);
    const handler = (event: MediaQueryListEvent) => setPrefersReducedMotion(event.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  const readinessRatio = useMemo(() => {
    const actionScore = totalActionsCount > 0 ? completedActionsCount / totalActionsCount : 0;
    const milestoneWeight = Math.min(1, completedMilestonesCount / Math.max(1, totalActionsCount * 4));
    return Math.min(1, actionScore * 0.75 + milestoneWeight * 0.25);
  }, [completedActionsCount, totalActionsCount, completedMilestonesCount]);

  const telemetryScore = useMemo(() => computeTelemetryHealthScore(health), [health]);
  const scenarioConfig = SCENARIO_PROFILES[scenario];

  // Mission readiness modifier combines checklist execution, live telemetry, and ACO lock
  const readinessBoost = useMemo(() => {
    const checklistContribution = (readinessRatio - 0.35) * 7.2; // -2.5% to +4.7%
    const telemetryContribution = (telemetryScore - 92) * 0.28;
    const acoContribution = autoCycleOps ? 1.4 + Math.min(1.2, cycleCount * 0.15) : 0;
    return checklistContribution + telemetryContribution + acoContribution;
  }, [readinessRatio, telemetryScore, autoCycleOps, cycleCount]);

  const trajectoryData: TrajectoryPoint[] = useMemo(() => {
    return MISSION_PHASES.map((phase, idx) => {
      const baseline = phase.baseProb;
      const horizonScale = 0.65 + idx * 0.1;
      const projectedRaw =
        baseline +
        readinessBoost * horizonScale +
        scenarioConfig.modifier * phase.riskFactor;
      const probability = clampProb(projectedRaw);
      const halfBand = Number(
        (scenarioConfig.uncertaintySpread * (0.65 + idx * 0.14) * (1.12 - readinessRatio * 0.22)).toFixed(1)
      );
      const confidenceLow = clampProb(probability - halfBand, 40, probability);
      const confidenceHigh = clampProb(probability + halfBand, probability, 99.6);

      return {
        stage: phase.stage,
        windowLabel: phase.windowLabel,
        probability,
        baseline,
        confidenceLow,
        confidenceHigh,
        confidenceRange: [confidenceLow, confidenceHigh],
        driver: phase.driver,
      };
    });
  }, [readinessBoost, readinessRatio, scenarioConfig]);

  const currentTerminalProbability = useMemo(() => {
    const lastStage = trajectoryData[trajectoryData.length - 1];
    return lastStage ? lastStage.probability : 88.6;
  }, [trajectoryData]);

  // Initialize and stream the rolling live session series
  const [liveSeries, setLiveSeries] = useState<LiveTelemetryPoint[]>(() => {
    const now = Date.now();
    const initialPoints: LiveTelemetryPoint[] = [];
    const cpuHistory = health?.cpu.history ?? [];
    const latencyHistory = health?.latency.history ?? [];

    for (let i = 15; i >= 0; i--) {
      const ts = new Date(now - i * 2500);
      const cpuSample = cpuHistory[cpuHistory.length - 1 - i] ?? (22 + ((i * 7) % 11));
      const rttSample = latencyHistory[latencyHistory.length - 1 - i] ?? (24 + ((i * 5) % 9));
      const harmonicWave = Math.sin((16 - i) * 0.55) * 0.7;
      const signalIntegrity = clampProb(98 - Math.max(0, cpuSample - 40) * 0.2 - Math.max(0, rttSample - 30) * 0.08, 60, 99.5);
      const prob = clampProb(currentTerminalProbability + harmonicWave + (signalIntegrity - 94) * 0.15);
      const halfBand = scenarioConfig.uncertaintySpread;
      const low = clampProb(prob - halfBand, 40, prob);
      const high = clampProb(prob + halfBand, prob, 99.6);

      initialPoints.push({
        timestamp: formatClockTime(ts),
        probability: prob,
        baseline: 88.6,
        signalIntegrity,
        confidenceLow: low,
        confidenceHigh: high,
        confidenceRange: [low, high],
        cpuLoad: Math.round(cpuSample),
        latencyMs: Math.round(rttSample),
      });
    }
    return initialPoints;
  });

  const latestPropsRef = useRef({
    currentTerminalProbability,
    telemetryScore,
    scenarioConfig,
    health,
    eventLogsCount,
  });

  latestPropsRef.current = {
    currentTerminalProbability,
    telemetryScore,
    scenarioConfig,
    health,
    eventLogsCount,
  };

  const appendLiveSample = () => {
    const {
      currentTerminalProbability: targetProb,
      telemetryScore: sigIntegrity,
      scenarioConfig: activeScenario,
      health: currentHealth,
      eventLogsCount: logsCount,
    } = latestPropsRef.current;

    setLiveSeries((prev) => {
      const phaseJitter = Math.sin((prev.length + logsCount) * 0.72) * 0.55;
      const cpuLoad = currentHealth?.cpu.loadPercent ?? 26;
      const latencyMs = currentHealth?.latency.currentMs ?? 28;
      const prob = clampProb(targetProb + phaseJitter + (sigIntegrity - 93) * 0.14);
      const halfBand = activeScenario.uncertaintySpread;
      const low = clampProb(prob - halfBand, 40, prob);
      const high = clampProb(prob + halfBand, prob, 99.6);

      const nextPoint: LiveTelemetryPoint = {
        timestamp: formatClockTime(new Date()),
        probability: prob,
        baseline: 88.6,
        signalIntegrity: sigIntegrity,
        confidenceLow: low,
        confidenceHigh: high,
        confidenceRange: [low, high],
        cpuLoad,
        latencyMs,
      };

      return [...prev.slice(-23), nextPoint];
    });
  };

  // Append sample whenever real HealthData ping arrives
  const lastPingRef = useRef<string | undefined>(health?.latency.lastPingTime);
  useEffect(() => {
    if (!isLiveStreaming) return;
    if (health?.latency.lastPingTime && health.latency.lastPingTime !== lastPingRef.current) {
      lastPingRef.current = health.latency.lastPingTime;
      appendLiveSample();
    }
  }, [health?.latency.lastPingTime, isLiveStreaming]);

  // Fallback heartbeat when live feed is active so timestamps advance steadily
  useEffect(() => {
    if (!isLiveStreaming || viewMode !== 'live') return;
    const timer = setInterval(() => {
      appendLiveSample();
    }, 3000);
    return () => clearInterval(timer);
  }, [isLiveStreaming, viewMode]);

  const handleScenarioChange = (nextScenario: ScenarioProfile) => {
    if (nextScenario === scenario) return;
    setScenario(nextScenario);
    onAddLog?.(
      'system',
      `Mission probability profile calibrated to ${SCENARIO_PROFILES[nextScenario].label}`,
      `PROB_${nextScenario.toUpperCase()}`
    );
  };

  const handleResetLiveBuffer = () => {
    setLiveSeries((prev) => {
      const latest = prev[prev.length - 1];
      if (!latest) return prev;
      return [
        {
          ...latest,
          timestamp: formatClockTime(new Date()),
        },
      ];
    });
    appendLiveSample();
  };

  const activeHeadlinePoint =
    viewMode === 'trajectory'
      ? trajectoryData[trajectoryData.length - 1]
      : liveSeries[liveSeries.length - 1];

  const headlineProbability = activeHeadlinePoint?.probability ?? currentTerminalProbability;
  const headlineLow = activeHeadlinePoint?.confidenceLow ?? clampProb(headlineProbability - 3.4);
  const headlineHigh = activeHeadlinePoint?.confidenceHigh ?? clampProb(headlineProbability + 3.4);
  const gateMargin = Number((headlineProbability - 85).toFixed(1));
  const isAboveGate = gateMargin >= 0;

  return (
    <div className="bg-[#0d131a] border border-[#1e293b] rounded-lg p-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 pb-5 border-b border-[#1e293b]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <TrendingUp className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-100 tracking-tight text-balance">
              Mission Success Probability
            </h2>
          </div>
          <p className="text-xs text-slate-400 font-mono tabular-nums">
            Nephilim Drop (May 14, 2026) · 95% CI {headlineLow.toFixed(1)}%–{headlineHigh.toFixed(1)}% · Readiness {completedActionsCount}/{totalActionsCount} · {autoCycleOps ? `ACO Cycle #${cycleCount}` : 'Manual Hold'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* View Mode Segmented Control */}
          <div
            role="group"
            aria-label="Probability chart time mode"
            className="inline-flex bg-[#090d11] border border-[#1e293b] rounded-md p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode('trajectory')}
              aria-pressed={viewMode === 'trajectory'}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'trajectory'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              Trajectory Horizon
            </button>
            <button
              type="button"
              onClick={() => setViewMode('live')}
              aria-pressed={viewMode === 'live'}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'live'
                  ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              Live Session Feed
            </button>
          </div>

          {/* Scenario Profile Segmented Control */}
          <div
            role="group"
            aria-label="Mission scenario calibration"
            className="inline-flex bg-[#090d11] border border-[#1e293b] rounded-md p-0.5"
          >
            {(Object.keys(SCENARIO_PROFILES) as ScenarioProfile[]).map((key) => {
              const active = scenario === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleScenarioChange(key)}
                  aria-pressed={active}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? key === 'interference'
                        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                        : 'bg-slate-800 text-slate-100 border border-slate-700'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {SCENARIO_PROFILES[key].label}
                </button>
              );
            })}
          </div>

          {/* Live Stream Controls */}
          {viewMode === 'live' && (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsLiveStreaming((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#090d11] border border-[#1e293b] rounded-md text-slate-300 hover:text-white hover:border-slate-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isLiveStreaming ? (
                  <>
                    <Pause className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    <span>Resume</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleResetLiveBuffer}
                title="Reset rolling telemetry window"
                aria-label="Reset rolling telemetry window"
                className="inline-flex items-center justify-center p-1.5 bg-[#090d11] border border-[#1e293b] rounded-md text-slate-400 hover:text-slate-100 hover:border-slate-600 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* KPI Summary Strip (4 concise metrics) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-4 border-b border-[#1e293b]/80">
        <div className="bg-[#090d11] border border-[#1e293b] rounded-md px-4 py-3">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span>Projected Success</span>
            {isAboveGate ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            )}
          </div>
          <div className="flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-xl font-bold text-slate-100">
              {headlineProbability.toFixed(1)}%
            </span>
            <span className={`text-xs font-medium ${isAboveGate ? 'text-emerald-400' : 'text-amber-400'}`}>
              {gateMargin >= 0 ? '+' : ''}
              {gateMargin.toFixed(1)}% vs 85% gate
            </span>
          </div>
        </div>

        <div className="bg-[#090d11] border border-[#1e293b] rounded-md px-4 py-3">
          <div className="text-xs text-slate-400 mb-1">Confidence Margin</div>
          <div className="flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-xl font-bold text-sky-400">
              ±{((headlineHigh - headlineLow) / 2).toFixed(1)}%
            </span>
            <span className="text-xs text-slate-400">
              [{headlineLow.toFixed(1)}–{headlineHigh.toFixed(1)}%]
            </span>
          </div>
        </div>

        <div className="bg-[#090d11] border border-[#1e293b] rounded-md px-4 py-3">
          <div className="text-xs text-slate-400 mb-1">Day 2 Readiness Weight</div>
          <div className="flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-xl font-bold text-slate-100">
              {Math.round(readinessRatio * 100)}%
            </span>
            <span className="text-xs text-slate-400">
              {completedActionsCount} of {totalActionsCount} actions locked
            </span>
          </div>
        </div>

        <div className="bg-[#090d11] border border-[#1e293b] rounded-md px-4 py-3">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span>Telemetry Integrity</span>
            <Activity className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
          </div>
          <div className="flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-xl font-bold text-slate-100">
              {telemetryScore.toFixed(1)}%
            </span>
            <span className="text-xs text-slate-400">
              {health ? `${health.cpu.loadPercent}% CPU · ${health.latency.currentMs}ms` : 'Awaiting ping'}
            </span>
          </div>
        </div>
      </div>

      {/* Recharts Visualization */}
      <div
        className="pt-5"
        role="region"
        aria-label="Mission success probability over time chart"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3 text-xs text-slate-400">
          <span>{scenarioConfig.description}</span>
          <div className="flex flex-wrap items-center gap-4 font-mono">
            <span className="inline-flex items-center gap-1.5 text-emerald-300">
              <span className="w-3 h-0.5 bg-emerald-400 inline-block" aria-hidden="true" />
              Projected Probability
            </span>
            <span className="inline-flex items-center gap-1.5 text-sky-300">
              <span className="w-3 h-2.5 bg-sky-500/20 border border-sky-400/50 inline-block rounded-xs" aria-hidden="true" />
              {viewMode === 'trajectory' ? '95% Confidence Band' : 'Signal Integrity'}
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <span className="w-3 h-0.5 border-t border-dashed border-slate-400 inline-block" aria-hidden="true" />
              Canon Baseline
            </span>
          </div>
        </div>

        <div className="h-72 sm:h-80 w-full bg-[#090d11] border border-[#1e293b] rounded-md p-3">
          <ResponsiveContainer width="100%" height="100%">
            {viewMode === 'trajectory' ? (
              <ComposedChart
                data={trajectoryData}
                margin={{ top: 14, right: 20, left: 0, bottom: 6 }}
              >
                <defs>
                  <linearGradient id="missionConfidenceFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity={0.04} />
                  </linearGradient>
                  <linearGradient id="missionProbabilityStrokeGlow" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#10b981" />
                    <stop offset="100%" stopColor="#34d399" />
                  </linearGradient>
                </defs>

                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />

                <XAxis
                  dataKey="stage"
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: '#1e293b' }}
                />

                <YAxis
                  domain={[40, 100]}
                  ticks={[40, 55, 70, 85, 100]}
                  tickFormatter={(value: number) => `${value}%`}
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: '#1e293b' }}
                  width={44}
                />

                <Tooltip
                  content={<ProbabilityTooltip mode="trajectory" />}
                  cursor={{ stroke: '#334155', strokeDasharray: '4 4' }}
                />

                <ReferenceLine
                  y={85}
                  stroke="#d99b38"
                  strokeDasharray="5 4"
                  label={{
                    value: '85% Launch Gate',
                    position: 'insideBottomRight',
                    fill: '#d99b38',
                    fontSize: 11,
                  }}
                />

                <Area
                  type="monotone"
                  dataKey="confidenceRange"
                  stroke="none"
                  fill="url(#missionConfidenceFill)"
                  isAnimationActive={!prefersReducedMotion}
                />

                <Line
                  type="monotone"
                  dataKey="baseline"
                  stroke="#64748b"
                  strokeWidth={1.75}
                  strokeDasharray="5 4"
                  dot={{ r: 2.5, fill: '#64748b', strokeWidth: 0 }}
                  activeDot={{ r: 4, fill: '#94a3b8' }}
                  isAnimationActive={!prefersReducedMotion}
                />

                <Line
                  type="monotone"
                  dataKey="probability"
                  stroke="url(#missionProbabilityStrokeGlow)"
                  strokeWidth={2.75}
                  dot={{ r: 4, fill: '#090d11', stroke: '#10b981', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: '#10b981', stroke: '#ecfdf5', strokeWidth: 1.5 }}
                  isAnimationActive={!prefersReducedMotion}
                />
              </ComposedChart>
            ) : (
              <ComposedChart
                data={liveSeries}
                margin={{ top: 14, right: 20, left: 0, bottom: 6 }}
              >
                <defs>
                  <linearGradient id="liveProbAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>

                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />

                <XAxis
                  dataKey="timestamp"
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: '#1e293b' }}
                  minTickGap={24}
                />

                <YAxis
                  domain={[40, 100]}
                  ticks={[40, 55, 70, 85, 100]}
                  tickFormatter={(value: number) => `${value}%`}
                  stroke="#64748b"
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: '#1e293b' }}
                  width={44}
                />

                <Tooltip
                  content={<ProbabilityTooltip mode="live" />}
                  cursor={{ stroke: '#334155', strokeDasharray: '4 4' }}
                />

                <ReferenceLine
                  y={85}
                  stroke="#d99b38"
                  strokeDasharray="5 4"
                  label={{
                    value: '85% Launch Gate',
                    position: 'insideBottomRight',
                    fill: '#d99b38',
                    fontSize: 11,
                  }}
                />

                <Area
                  type="monotone"
                  dataKey="probability"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fill="url(#liveProbAreaFill)"
                  dot={false}
                  activeDot={{ r: 5, fill: '#10b981', stroke: '#ecfdf5', strokeWidth: 1.5 }}
                  isAnimationActive={false}
                />

                <Line
                  type="monotone"
                  dataKey="signalIntegrity"
                  stroke="#38bdf8"
                  strokeWidth={1.75}
                  dot={false}
                  activeDot={{ r: 4, fill: '#38bdf8' }}
                  isAnimationActive={false}
                />

                <Line
                  type="monotone"
                  dataKey="baseline"
                  stroke="#64748b"
                  strokeWidth={1.5}
                  strokeDasharray="5 4"
                  dot={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
