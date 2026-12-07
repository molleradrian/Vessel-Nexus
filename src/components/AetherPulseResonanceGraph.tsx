import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  BarChart,
  Bar,
  Cell
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Activity, 
  Radio, 
  Zap, 
  Sparkles, 
  Layers, 
  ShieldAlert, 
  RefreshCw, 
  Sliders, 
  CheckCircle2, 
  Maximize2, 
  Play, 
  Square, 
  BarChart2, 
  Compass, 
  Cpu, 
  Flame,
  Info
} from 'lucide-react';
import { CANON_DATA } from '../constants';
import { TermTooltip } from './TermTooltip';

// Project telemetry metadata
export interface ProjectHarmonicState {
  id: string;
  name: string;
  canonKey: keyof typeof CANON_DATA.projects | 'nephilim_drop';
  format: string;
  status: string;
  baseFreq: number; // in Hz
  harmonicHealth: number; // 0 - 100%
  phaseCoherence: number; // 0 - 100%
  phononTaxRatio: number; // 0 - 100%
  color: string;
  axiomAnchor: string;
}

export interface PulseDataPoint {
  timestamp: string;
  timeIndex: number;
  i_am_breathe: number;
  aether_extension: number;
  delta_triode: number;
  crt: number;
  academy_modules: number;
  nephilim_drop: number;
  globalResonance: number;
  phononTax: number;
}

const PROJECT_CONFIGS: ProjectHarmonicState[] = [
  {
    id: 'i_am_breathe',
    name: 'I AM BREATHE',
    canonKey: 'i_am_breathe',
    format: CANON_DATA.projects.i_am_breathe.format,
    status: CANON_DATA.projects.i_am_breathe.status,
    baseFreq: 432.0,
    harmonicHealth: 98.4,
    phaseCoherence: 99.1,
    phononTaxRatio: 3.2,
    color: '#10b981', // emerald
    axiomAnchor: 'Axiom 0 (Ψ₀)'
  },
  {
    id: 'aether_extension',
    name: 'Aether Extension',
    canonKey: 'aether_extension',
    format: CANON_DATA.projects.aether_extension.format,
    status: CANON_DATA.projects.aether_extension.status,
    baseFreq: 426.88,
    harmonicHealth: 94.8,
    phaseCoherence: 96.2,
    phononTaxRatio: 8.5,
    color: '#06b6d4', // cyan
    axiomAnchor: 'Axiom 0.1 (Fluctuation)'
  },
  {
    id: 'delta_triode',
    name: 'Delta Triode',
    canonKey: 'delta_triode',
    format: CANON_DATA.projects.delta_triode.format,
    status: CANON_DATA.projects.delta_triode.status,
    baseFreq: 528.0,
    harmonicHealth: 96.2,
    phaseCoherence: 95.0,
    phononTaxRatio: 6.1,
    color: '#f59e0b', // amber
    axiomAnchor: 'Axiom 1 (∆ = 1)'
  },
  {
    id: 'crt',
    name: 'Cosmic Ripple Tracker',
    canonKey: 'crt',
    format: CANON_DATA.projects.crt.format,
    status: CANON_DATA.projects.crt.status,
    baseFreq: 440.0,
    harmonicHealth: 91.5,
    phaseCoherence: 93.8,
    phononTaxRatio: 12.4,
    color: '#ec4899', // pink/rose
    axiomAnchor: 'Axiom 1 (c-Propagation)'
  },
  {
    id: 'academy_modules',
    name: 'Academy Modules',
    canonKey: 'academy_modules',
    format: CANON_DATA.projects.academy_modules.format,
    status: CANON_DATA.projects.academy_modules.status,
    baseFreq: 396.0,
    harmonicHealth: 97.0,
    phaseCoherence: 98.4,
    phononTaxRatio: 4.0,
    color: '#a855f7', // purple
    axiomAnchor: 'Axiom 0 -> 1'
  },
  {
    id: 'nephilim_drop',
    name: 'Nephilim Drop (Mars)',
    canonKey: 'nephilim_drop',
    format: 'Interplanetary Mission Vector',
    status: CANON_DATA.mission_vector.status,
    baseFreq: 426.88,
    harmonicHealth: 99.5,
    phaseCoherence: 99.8,
    phononTaxRatio: 2.1,
    color: '#3b82f6', // blue
    axiomAnchor: 'Utopia Planitia 4.2m'
  }
];

export const AetherPulseResonanceGraph: React.FC = () => {
  const [isLiveStream, setIsLiveStream] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'wave' | 'radar' | 'breakdown'>('wave');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [anomalyMode, setAnomalyMode] = useState<boolean>(false);
  const [harmonicBoostActive, setHarmonicBoostActive] = useState<boolean>(false);
  const [dataPoints, setDataPoints] = useState<PulseDataPoint[]>([]);

  const tickRef = useRef<number>(0);

  // Generate initial history buffer
  useEffect(() => {
    const initialHistory: PulseDataPoint[] = [];
    const now = Date.now();
    for (let i = 24; i >= 0; i--) {
      const t = (now - i * 1000) / 1000;
      const point = generateDataPoint(t, 24 - i, anomalyMode, harmonicBoostActive);
      initialHistory.push(point);
    }
    setDataPoints(initialHistory);
    tickRef.current = 25;
  }, []);

  // Helper to synthesize authentic wave harmonics
  function generateDataPoint(
    timeSec: number, 
    idx: number, 
    isAnomaly: boolean, 
    isBoost: boolean
  ): PulseDataPoint {
    const noise = (Math.sin(timeSec * 3.7) + Math.cos(timeSec * 2.1)) * 2;
    const boostMultiplier = isBoost ? 1.08 : 1.0;
    const anomalyPenalty = isAnomaly ? 18 * Math.sin(timeSec * 5) : 0;

    // Harmonically coherent sine pulses matching canon frequencies
    const iam = Math.min(100, Math.max(50, (92 + Math.sin(timeSec * 1.2) * 5 + noise * 0.8) * boostMultiplier - (isAnomaly ? 8 : 0)));
    const aether = Math.min(100, Math.max(45, (88 + Math.sin(timeSec * 1.8 + 1.2) * 7 + noise) * boostMultiplier - anomalyPenalty));
    const triode = Math.min(100, Math.max(50, (90 + Math.cos(timeSec * 1.5 + 2.0) * 6 + noise * 0.7) * boostMultiplier - (isAnomaly ? 12 : 0)));
    const crt = Math.min(100, Math.max(40, (86 + Math.sin(timeSec * 2.2 + 0.8) * 8 + noise * 1.2) * boostMultiplier - anomalyPenalty * 1.2));
    const academy = Math.min(100, Math.max(55, (94 + Math.cos(timeSec * 0.9 + 3.1) * 4 + noise * 0.5) * boostMultiplier));
    const nephilim = Math.min(100, Math.max(60, (96 + Math.sin(timeSec * 0.6 + 4.2) * 3 + noise * 0.4) * boostMultiplier));

    const global = (iam + aether + triode + crt + academy + nephilim) / 6;
    const phonon = Math.max(1, (100 - global) * 0.35 + (isAnomaly ? 14 : 0));

    const date = new Date(timeSec * 1000);
    const timeStr = `${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}`;

    return {
      timestamp: timeStr,
      timeIndex: idx,
      i_am_breathe: Number(iam.toFixed(1)),
      aether_extension: Number(aether.toFixed(1)),
      delta_triode: Number(triode.toFixed(1)),
      crt: Number(crt.toFixed(1)),
      academy_modules: Number(academy.toFixed(1)),
      nephilim_drop: Number(nephilim.toFixed(1)),
      globalResonance: Number(global.toFixed(1)),
      phononTax: Number(phonon.toFixed(2))
    };
  }

  // Real-time live data stream interval
  useEffect(() => {
    if (!isLiveStream) return;

    const interval = setInterval(() => {
      const nowSec = Date.now() / 1000;
      tickRef.current += 1;
      const newPoint = generateDataPoint(nowSec, tickRef.current, anomalyMode, harmonicBoostActive);

      setDataPoints(prev => {
        const next = [...prev.slice(1), newPoint];
        return next;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isLiveStream, anomalyMode, harmonicBoostActive]);

  // Radar chart multi-dimensional matrix
  const radarData = useMemo(() => {
    return [
      {
        subject: 'Axiomatic Ground (Ψ₀)',
        i_am_breathe: 99,
        aether_extension: 92,
        delta_triode: 94,
        crt: 88,
        academy_modules: 97,
        nephilim_drop: 98,
        fullMark: 100
      },
      {
        subject: '1+1=1 Symmetry',
        i_am_breathe: 98,
        aether_extension: 95,
        delta_triode: 97,
        crt: 91,
        academy_modules: 96,
        nephilim_drop: 100,
        fullMark: 100
      },
      {
        subject: 'Wave Resonance (Hz)',
        i_am_breathe: 95,
        aether_extension: 96,
        delta_triode: 92,
        crt: 90,
        academy_modules: 94,
        nephilim_drop: 99,
        fullMark: 100
      },
      {
        subject: 'Phonon Immunity',
        i_am_breathe: 97,
        aether_extension: 88,
        delta_triode: 91,
        crt: 84,
        academy_modules: 96,
        nephilim_drop: 98,
        fullMark: 100
      },
      {
        subject: 'Hardware & Regolith Sync',
        i_am_breathe: 86,
        aether_extension: 94,
        delta_triode: 99,
        crt: 93,
        academy_modules: 90,
        nephilim_drop: 99,
        fullMark: 100
      },
      {
        subject: 'Autonomous Dispersion',
        i_am_breathe: 96,
        aether_extension: 98,
        delta_triode: 93,
        crt: 95,
        academy_modules: 95,
        nephilim_drop: 97,
        fullMark: 100
      }
    ];
  }, []);

  // Latest snapshot metrics
  const latestPoint = dataPoints[dataPoints.length - 1] || {
    globalResonance: 94.2,
    phononTax: 2.14,
    i_am_breathe: 95,
    aether_extension: 92,
    delta_triode: 91,
    crt: 88,
    academy_modules: 96,
    nephilim_drop: 99
  };

  // Custom Recharts Tooltip
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-zinc-950/95 border border-zinc-700/80 p-3 rounded-xl shadow-2xl backdrop-blur-xl font-mono text-xs text-left">
          <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-zinc-800">
            <span className="text-emerald-400 font-bold text-[11px] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              T-INDEX: {label}
            </span>
            <span className="text-zinc-500 text-[10px]">AETHER-PULSE</span>
          </div>

          <div className="space-y-1">
            {payload.map((entry: any, index: number) => {
              const project = PROJECT_CONFIGS.find(p => p.id === entry.dataKey);
              const displayName = project ? project.name : entry.name;
              return (
                <div key={`item-${index}`} className="flex items-center justify-between gap-4 text-[10.5px]">
                  <span className="flex items-center gap-1.5" style={{ color: entry.color }}>
                    <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: entry.color }} />
                    <span className="text-zinc-300 font-medium">{displayName}</span>
                  </span>
                  <span className="font-bold font-mono" style={{ color: entry.color }}>
                    {entry.value}%
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-2 pt-1.5 border-t border-zinc-850 flex items-center justify-between text-[9px] text-zinc-500">
            <span>Equation: 1+1=1</span>
            <span className="text-emerald-500">CANONICAL_SYNC</span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 md:p-6 shadow-2xl font-sans text-zinc-100 relative overflow-hidden">
      
      {/* Top Header & Telemetry Badges */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-zinc-800/80">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-800/60 text-emerald-400 font-mono text-[10px] font-bold uppercase tracking-wider">
              <Activity className="w-3 h-3 text-emerald-400 animate-pulse" />
              REAL-TIME RECHARTS ENGINE
            </span>
            <span className="text-xs font-mono text-zinc-500 hidden sm:inline">
              // canon_sync.json Telemetry
            </span>
          </div>
          <h3 className="text-lg md:text-xl font-bold text-white tracking-tight flex items-center gap-2">
            Aether-Pulse Project Resonance Spectrum
          </h3>
          <p className="text-xs text-zinc-400 font-light mt-0.5">
            Continuous wave-vector monitoring of active canonical projects and harmonic cohesion ($1+1=1$).
          </p>
        </div>

        {/* Global Key Metric Cards */}
        <div className="flex items-center gap-3">
          {/* Aggregate Resonance */}
          <div className="px-3.5 py-2 rounded-xl bg-zinc-900/80 border border-zinc-800 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-950/60 border border-emerald-800/50 text-emerald-400">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <span className="block text-[9px] font-mono text-zinc-500 uppercase">Resonance Health</span>
              <span className="text-base font-bold font-mono text-emerald-400">
                {latestPoint.globalResonance}%
              </span>
            </div>
          </div>

          {/* Phonon Tax Ratio */}
          <div className="px-3.5 py-2 rounded-xl bg-zinc-900/80 border border-zinc-800 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-pink-950/60 border border-pink-800/50 text-pink-400">
              <Flame className="w-4 h-4" />
            </div>
            <div>
              <span className="block text-[9px] font-mono text-zinc-500 uppercase">Phonon Tax</span>
              <span className="text-base font-bold font-mono text-pink-400">
                {latestPoint.phononTax}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Control Navigation & Filter Ribbon */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 my-2 border-b border-zinc-800/60">
        
        {/* View Mode Tabs */}
        <div className="flex bg-zinc-900/90 p-1 border border-zinc-800 rounded-xl gap-1 self-start">
          {[
            { id: 'wave', label: 'Harmonic Stream', icon: Activity },
            { id: 'radar', label: '6-Axis Coherence Radar', icon: Compass },
            { id: 'breakdown', label: 'Project Health Grid', icon: BarChart2 }
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono transition-all cursor-pointer ${
                  isActive
                    ? 'bg-zinc-800 text-white font-bold shadow-sm border border-zinc-700/60'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-400' : ''}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Live Stream & Modulators Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Live Play/Pause */}
          <button
            onClick={() => setIsLiveStream(!isLiveStream)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
              isLiveStream
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-white'
            }`}
          >
            {isLiveStream ? (
              <>
                <Square className="w-3 h-3 fill-current text-emerald-400" />
                <span>STREAM: LIVE</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3 fill-current text-zinc-400" />
                <span>STREAM: PAUSED</span>
              </>
            )}
          </button>

          {/* Harmonic Boost Button */}
          <button
            onClick={() => {
              setHarmonicBoostActive(!harmonicBoostActive);
              if (!harmonicBoostActive) setAnomalyMode(false);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono transition-all cursor-pointer ${
              harmonicBoostActive
                ? 'bg-cyan-950 text-cyan-300 border border-cyan-500/60 font-bold shadow-[0_0_12px_rgba(6,182,212,0.2)]'
                : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-cyan-300'
            }`}
            title="Inject 426.88 Hz Coalescence Harmonic Boost"
          >
            <Sparkles className={`w-3 h-3 ${harmonicBoostActive ? 'text-cyan-400 animate-spin' : ''}`} />
            <span>426.88Hz BOOST</span>
          </button>

          {/* Anomaly Stress Test */}
          <button
            onClick={() => {
              setAnomalyMode(!anomalyMode);
              if (!anomalyMode) setHarmonicBoostActive(false);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono transition-all cursor-pointer ${
              anomalyMode
                ? 'bg-rose-950 text-rose-300 border border-rose-600 font-bold shadow-[0_0_12px_rgba(244,63,94,0.2)]'
                : 'bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-rose-400'
            }`}
            title="Simulate Entropy Perturbation and Phonon Spike"
          >
            <ShieldAlert className={`w-3 h-3 ${anomalyMode ? 'text-rose-400 animate-bounce' : ''}`} />
            <span>{anomalyMode ? 'ENTROPY STRESS' : 'SIMULATE STRESS'}</span>
          </button>
        </div>
      </div>

      {/* Project Filter Pills */}
      {activeTab === 'wave' && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-3 scrollbar-none">
          <button
            onClick={() => setSelectedProjectId('all')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono whitespace-nowrap transition-all cursor-pointer ${
              selectedProjectId === 'all'
                ? 'bg-emerald-500 text-black font-bold'
                : 'bg-zinc-900/60 text-zinc-400 border border-zinc-800 hover:text-white'
            }`}
          >
            All Projects (Composite)
          </button>

          {PROJECT_CONFIGS.map(proj => {
            const isSelected = selectedProjectId === proj.id;
            return (
              <button
                key={proj.id}
                onClick={() => setSelectedProjectId(proj.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono whitespace-nowrap border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-zinc-900 text-white font-bold shadow-sm'
                    : 'bg-zinc-950/80 text-zinc-400 border-zinc-850 hover:border-zinc-700'
                }`}
                style={{
                  borderColor: isSelected ? proj.color : undefined
                }}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: proj.color }} />
                <span>{proj.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main Charts Canvas View Area */}
      <div className="relative min-h-[340px] md:min-h-[380px] w-full bg-zinc-950/70 border border-zinc-900 rounded-xl p-3 md:p-4 flex flex-col justify-center">
        
        <AnimatePresence mode="wait">
          
          {/* 1. Real-time Harmonic Wave Stream (AreaChart / LineChart) */}
          {activeTab === 'wave' && (
            <motion.div
              key="wave-chart"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="w-full h-[320px] md:h-[360px]"
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dataPoints} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    {PROJECT_CONFIGS.map(p => (
                      <linearGradient key={`grad-${p.id}`} id={`color-${p.id}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={p.color} stopOpacity={0.4} />
                        <stop offset="95%" stopColor={p.color} stopOpacity={0.0} />
                      </linearGradient>
                    ))}
                    <linearGradient id="color-global" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>

                  <XAxis 
                    dataKey="timestamp" 
                    stroke="#52525b" 
                    tick={{ fill: '#71717a', fontSize: 10, fontFamily: 'monospace' }}
                    tickLine={{ stroke: '#27272a' }}
                  />
                  <YAxis 
                    domain={[40, 105]} 
                    stroke="#52525b" 
                    tick={{ fill: '#71717a', fontSize: 10, fontFamily: 'monospace' }}
                    tickLine={{ stroke: '#27272a' }}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend 
                    wrapperStyle={{ 
                      fontSize: '11px', 
                      fontFamily: 'monospace', 
                      paddingTop: '10px' 
                    }} 
                  />

                  {selectedProjectId === 'all' ? (
                    <>
                      {PROJECT_CONFIGS.map(proj => (
                        <Area
                          key={proj.id}
                          type="monotone"
                          dataKey={proj.id}
                          name={proj.name}
                          stroke={proj.color}
                          strokeWidth={1.8}
                          fillOpacity={1}
                          fill={`url(#color-${proj.id})`}
                          isAnimationActive={false}
                        />
                      ))}
                    </>
                  ) : (
                    (() => {
                      const activeProj = PROJECT_CONFIGS.find(p => p.id === selectedProjectId);
                      if (!activeProj) return null;
                      return (
                        <>
                          <Area
                            type="monotone"
                            dataKey={activeProj.id}
                            name={activeProj.name}
                            stroke={activeProj.color}
                            strokeWidth={2.5}
                            fillOpacity={1}
                            fill={`url(#color-${activeProj.id})`}
                            isAnimationActive={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="globalResonance"
                            name="Global Average (1+1=1)"
                            stroke="#10b981"
                            strokeDasharray="4 4"
                            strokeWidth={1.5}
                            dot={false}
                            isAnimationActive={false}
                          />
                        </>
                      );
                    })()
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </motion.div>
          )}

          {/* 2. Multi-Dimensional 6-Axis Radar Chart */}
          {activeTab === 'radar' && (
            <motion.div
              key="radar-chart"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="w-full h-[320px] md:h-[360px] flex items-center justify-center"
            >
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData} outerRadius="75%">
                  <PolarGrid stroke="#27272a" />
                  <PolarAngleAxis 
                    dataKey="subject" 
                    tick={{ fill: '#a1a1aa', fontSize: 10, fontFamily: 'monospace' }} 
                  />
                  <PolarRadiusAxis 
                    angle={30} 
                    domain={[0, 100]} 
                    tick={{ fill: '#52525b', fontSize: 8 }} 
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: '10px', fontFamily: 'monospace' }} />

                  <Radar
                    name="I AM BREATHE"
                    dataKey="i_am_breathe"
                    stroke="#10b981"
                    fill="#10b981"
                    fillOpacity={0.25}
                  />
                  <Radar
                    name="Aether Extension"
                    dataKey="aether_extension"
                    stroke="#06b6d4"
                    fill="#06b6d4"
                    fillOpacity={0.2}
                  />
                  <Radar
                    name="Delta Triode"
                    dataKey="delta_triode"
                    stroke="#f59e0b"
                    fill="#f59e0b"
                    fillOpacity={0.2}
                  />
                  <Radar
                    name="Cosmic Ripple Tracker"
                    dataKey="crt"
                    stroke="#ec4899"
                    fill="#ec4899"
                    fillOpacity={0.2}
                  />
                  <Radar
                    name="Nephilim Drop"
                    dataKey="nephilim_drop"
                    stroke="#3b82f6"
                    fill="#3b82f6"
                    fillOpacity={0.25}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </motion.div>
          )}

          {/* 3. Project Health & Harmonic Breakdown Grid */}
          {activeTab === 'breakdown' && (
            <motion.div
              key="breakdown-grid"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 w-full"
            >
              {PROJECT_CONFIGS.map(proj => {
                const liveHealth = latestPoint[proj.id as keyof PulseDataPoint] as number || proj.harmonicHealth;
                return (
                  <div
                    key={proj.id}
                    className="p-3.5 rounded-xl bg-zinc-900/60 border border-zinc-800 hover:border-zinc-700 transition-all text-left flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: proj.color }}
                          />
                          <h4 className="text-xs font-bold text-zinc-100 font-mono">
                            {proj.name}
                          </h4>
                        </div>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-zinc-400">
                          {proj.baseFreq} Hz
                        </span>
                      </div>

                      <div className="text-[10px] text-zinc-400 font-light mb-2">
                        {proj.format}
                      </div>

                      <div className="text-[9px] font-mono text-zinc-500 mb-3 flex items-center justify-between">
                        <span>Axiom Anchor:</span>
                        <span className="text-zinc-300 font-semibold">{proj.axiomAnchor}</span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div>
                      <div className="flex items-center justify-between text-[10px] font-mono mb-1">
                        <span className="text-zinc-500">Resonance Health</span>
                        <span className="font-bold" style={{ color: proj.color }}>
                          {liveHealth}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden border border-zinc-850">
                        <motion.div
                          className="h-full rounded-full"
                          style={{ backgroundColor: proj.color }}
                          animate={{ width: `${liveHealth}%` }}
                          transition={{ duration: 0.4 }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </motion.div>
          )}

        </AnimatePresence>

      </div>

      {/* Footer / Canon Sync Status */}
      <div className="mt-4 pt-3 border-t border-zinc-900 flex flex-col sm:flex-row items-center justify-between gap-2 text-[10px] font-mono text-zinc-500">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1 text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Coalescence Law Active
          </span>
          <span className="text-zinc-600">•</span>
          <span>Equation: {CANON_DATA.philosophy.equation}</span>
        </div>

        <div className="flex items-center gap-3">
          <span>Source: Gemini / Canon Vector</span>
          <span className="text-zinc-400">Target Date: {CANON_DATA.mission_vector.target_date}</span>
        </div>
      </div>

    </div>
  );
};

export default AetherPulseResonanceGraph;
