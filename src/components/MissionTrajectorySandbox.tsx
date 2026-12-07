import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { 
  Compass, 
  Orbit, 
  Layers, 
  Volume2, 
  VolumeX, 
  Play, 
  Pause, 
  RotateCcw, 
  Target, 
  Flame, 
  Zap, 
  CheckCircle2, 
  Send,
  Sliders,
  ChevronRight,
  Info,
  Save,
  Trash2,
  Database
} from 'lucide-react';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp
} from 'firebase/firestore';
import { CANON_DATA } from '../constants';
import {
  db,
  handleFirestoreError,
  OperationType,
  BLUEPRINT_LIMITS,
  sanitizeString,
  sanitizeId
} from '../firebase';
import { useFirebase } from '../contexts/FirebaseContext';

interface MissionTrajectorySandboxProps {
  onDispatchToAgent?: (data: { title: string; category: string; description: string; parameters: any }) => void;
  onAddLog?: (type: 'system' | 'action' | 'phase' | 'view', message: string, code?: string) => void;
}

export const MissionTrajectorySandbox: React.FC<MissionTrajectorySandboxProps> = ({
  onDispatchToAgent,
  onAddLog
}) => {
  // Trajectory Simulation State
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [transitProgress, setTransitProgress] = useState<number>(0.68); // 0 (Earth) to 1 (Mars Utopia Planitia)
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);

  // Substrate & Descent Parameters
  const [penetrationDepth, setPenetrationDepth] = useState<number>(4.2); // meters
  const [silicaMass, setSilicaMass] = useState<number>(1.618); // kg (golden ratio)
  const [harmonicFreq, setHarmonicFreq] = useState<number>(426.88); // Hz
  const [entryAngle, setEntryAngle] = useState<number>(11.4); // degrees entry corridor
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);

  // Audio Context Ref
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);

  // Firestore Snapshot Persistence
  const { user, authReady, signInWithGoogle } = useFirebase();
  const [snapshotLabel, setSnapshotLabel] = useState<string>('');
  const [savingSnapshot, setSavingSnapshot] = useState<boolean>(false);
  const [savedSnapshots, setSavedSnapshots] = useState<Array<{
    id: string;
    label: string;
    penetrationDepth: number;
    silicaMass: number;
    harmonicFreq: number;
    entryAngle: number;
    coherenceScore: number;
  }>>([]);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setSavedSnapshots([]);
      return;
    }

    const colPath = `users/${user.uid}/trajectory_snapshots`;
    const q = query(
      collection(db, 'users', user.uid, 'trajectory_snapshots'),
      where('userId', '==', user.uid),
      limit(25)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setSavedSnapshots(
          snap.docs
            .map((d) => {
              const data = d.data();
              const createdMs = typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : 0;
              return {
                id: d.id,
                label: String(data.label || 'Calibration'),
                penetrationDepth: Number(data.penetrationDepth ?? 4.2),
                silicaMass: Number(data.silicaMass ?? 1.618),
                harmonicFreq: Number(data.harmonicFreq ?? 426.88),
                entryAngle: Number(data.entryAngle ?? 11.4),
                coherenceScore: Number(data.coherenceScore ?? 99.8),
                _createdMs: createdMs,
              };
            })
            .sort((a, b) => b._createdMs - a._createdMs)
            .slice(0, 12)
            .map(({ _createdMs, ...rest }) => rest)
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, colPath);
      }
    );

    return () => unsubscribe();
  }, [authReady, user]);

  // Web Audio Tone Generator for 426.88 Hz
  useEffect(() => {
    if (audioEnabled) {
      try {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        const ctx = new AudioContextClass();
        audioCtxRef.current = ctx;

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(harmonicFreq, ctx.currentTime);
        gain.gain.setValueAtTime(0.04, ctx.currentTime); // Gentle non-piercing volume

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();

        oscRef.current = osc;
        gainRef.current = gain;
      } catch (err) {
        console.warn("Audio Context init blocked:", err);
      }
    } else {
      if (oscRef.current) {
        try {
          oscRef.current.stop();
          oscRef.current.disconnect();
        } catch {}
        oscRef.current = null;
      }
      if (audioCtxRef.current) {
        try {
          audioCtxRef.current.close();
        } catch {}
        audioCtxRef.current = null;
      }
    }

    return () => {
      if (oscRef.current) {
        try {
          oscRef.current.stop();
          oscRef.current.disconnect();
        } catch {}
      }
      if (audioCtxRef.current) {
        try {
          audioCtxRef.current.close();
        } catch {}
      }
    };
  }, [audioEnabled]);

  // Update oscillator frequency if active
  useEffect(() => {
    if (oscRef.current && audioCtxRef.current) {
      oscRef.current.frequency.setTargetAtTime(harmonicFreq, audioCtxRef.current.currentTime, 0.05);
    }
  }, [harmonicFreq]);

  // Animation frame loop for transit progress
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setTransitProgress(prev => {
        const next = prev + 0.0015 * playbackSpeed;
        return next >= 1 ? 0 : next;
      });
    }, 50);

    return () => clearInterval(interval);
  }, [isPlaying, playbackSpeed]);

  // Computed Trajectory Metrics
  const isHarmonicLocked = Math.abs(harmonicFreq - 426.88) < 0.25;
  const coherenceScore = isHarmonicLocked 
    ? (99.8 - Math.abs(penetrationDepth - 4.2) * 1.5).toFixed(2)
    : (92.4 - Math.abs(harmonicFreq - 426.88) * 0.4).toFixed(2);

  const deltaVBudget = (5.62 + (entryAngle - 11.4) * 0.12).toFixed(2); // km/s
  const surfaceDecelG = (8.4 + (silicaMass / 1.618) * 1.2).toFixed(1);
  const thermalPeak = (1480 + (entryAngle - 11.4) * 45).toFixed(0); // °C

  const waypoints = [
    { id: 'T0', label: 'T-0 Terrestrial Departure', pos: 0.0, date: 'Oct 2025' },
    { id: 'TMI', label: 'Trans-Mars Injection Burn', pos: 0.15, date: 'Nov 2025' },
    { id: 'MCC', label: 'Mid-Course Harmonic Null', pos: 0.50, date: 'Feb 2026' },
    { id: 'MOI', label: 'Mars Orbital Insertion', pos: 0.85, date: 'Apr 2026' },
    { id: 'ABR', label: 'Hypersonic Aerobraking', pos: 0.94, date: 'May 10, 2026' },
    { id: 'DROP', label: 'Nephilim Drop · Utopia Planitia', pos: 1.0, date: 'May 14, 2026' }
  ];

  const currentWaypoint = waypoints.reduce((prev, curr) => {
    return transitProgress >= curr.pos ? curr : prev;
  }, waypoints[0]);

  const handleResetNominal = () => {
    setPenetrationDepth(4.2);
    setSilicaMass(1.618);
    setHarmonicFreq(426.88);
    setEntryAngle(11.4);
    if (onAddLog) {
      onAddLog('action', 'Mission trajectory calibrated to nominal parameters (4.2m · 426.88 Hz · 1.618kg)', 'NOMINAL_CAL');
    }
  };

  const handleDispatch = () => {
    const payload = {
      title: "Utopia Planitia Orbital Descent Alignment",
      category: "Mission Trajectory",
      description: `Execute autonomous descent corridor verification at Utopia Planitia. Target depth ${penetrationDepth.toFixed(1)}m, Silica Mass ${silicaMass.toFixed(3)}kg, Harmonic Lock ${harmonicFreq.toFixed(2)}Hz.`,
      parameters: {
        penetrationDepth,
        silicaMass,
        harmonicFreq,
        coherenceScore: parseFloat(coherenceScore),
        entryAngle,
        targetCoordinates: CANON_DATA.mission_vector.coordinates
      }
    };

    if (onDispatchToAgent) {
      onDispatchToAgent(payload);
    }
    if (onAddLog) {
      onAddLog('action', `Dispatched trajectory vector to Aetherium Core AI (Coherence: ${coherenceScore}%)`, 'VECTOR_DISPATCH');
    }
  };

  const handleSaveSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified || savingSnapshot) return;
    const snapId = sanitizeId(`snap-${Date.now()}`, 'snap');
    const docPath = `users/${user.uid}/trajectory_snapshots/${snapId}`;
    const safeLabel = sanitizeString(
      snapshotLabel || `Utopia Calibration (${harmonicFreq.toFixed(2)} Hz)`,
      BLUEPRINT_LIMITS.SNAPSHOT_LABEL_MAX_LENGTH,
      'Utopia Calibration'
    );
    const clampedCoherence = Math.min(100, Math.max(0, Number(parseFloat(coherenceScore))));

    setSavingSnapshot(true);
    try {
      await setDoc(doc(db, 'users', user.uid, 'trajectory_snapshots', snapId), {
        userId: user.uid,
        label: safeLabel,
        penetrationDepth: Math.min(100, Math.max(0, Number(penetrationDepth))),
        silicaMass: Math.min(100, Math.max(0, Number(silicaMass))),
        harmonicFreq: Math.min(2000, Math.max(1, Number(harmonicFreq))),
        entryAngle: Math.min(90, Math.max(0, Number(entryAngle))),
        coherenceScore: clampedCoherence,
        createdAt: serverTimestamp(),
      });
      setSnapshotLabel('');
      if (onAddLog) {
        onAddLog('action', `Saved trajectory preset "${safeLabel}" to Firestore`, 'TRAJ_SAVE');
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleLoadSnapshot = (snap: typeof savedSnapshots[number]) => {
    setPenetrationDepth(snap.penetrationDepth);
    setSilicaMass(snap.silicaMass);
    setHarmonicFreq(snap.harmonicFreq);
    setEntryAngle(snap.entryAngle);
    if (onAddLog) {
      onAddLog('action', `Loaded trajectory preset "${snap.label}"`, 'TRAJ_LOAD');
    }
  };

  const handleDeleteSnapshot = async (snapId: string) => {
    if (!user) return;
    const docPath = `users/${user.uid}/trajectory_snapshots/${snapId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'trajectory_snapshots', snapId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Top Telemetry Header */}
      <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-6 backdrop-blur-md relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-5 pointer-events-none">
          <Orbit className="w-48 h-48 text-emerald-400" />
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center gap-3 text-xs font-mono text-zinc-400 mb-2">
              <span className="text-emerald-400 font-bold">MISSION VECTOR SANDBOX</span>
              <span>/</span>
              <span>UTOPIA PLANITIA CORRIDOR</span>
              <span>/</span>
              <span>CANON LOCK 1+1=1</span>
            </div>
            <h2 className="text-2xl font-bold font-mono tracking-tight text-white flex items-center gap-3">
              Orbital Trajectory & Regolith Penetration Engine
            </h2>
            <p className="text-sm text-zinc-400 mt-1 max-w-2xl">
              Simulate the trans-planetary transfer geometry from Earth launch through hypersonic atmospheric entry and 
              sub-surface anchor descent into Martian regolith at {CANON_DATA.mission_vector.coordinates}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleResetNominal}
              className="px-3.5 py-2 rounded-lg bg-zinc-900 border border-zinc-700 hover:border-emerald-500/50 text-zinc-300 hover:text-white font-mono text-xs flex items-center gap-2 transition-all cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
              RESET NOMINAL
            </button>

            <button
              onClick={() => setAudioEnabled(prev => !prev)}
              className={`px-3.5 py-2 rounded-lg border font-mono text-xs flex items-center gap-2 transition-all cursor-pointer ${
                audioEnabled 
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400' 
                  : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-zinc-200'
              }`}
              title="Toggle audible 426.88 Hz pure sine wave generator"
            >
              {audioEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5" />}
              {audioEnabled ? '426.88 Hz AUDIO ON' : 'HARMONIC AUDIO OFF'}
            </button>

            <button
              onClick={handleDispatch}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold font-mono text-xs flex items-center gap-2 transition-all shadow-[0_0_15px_rgba(16,185,129,0.3)] cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              DISPATCH TO AI CORE
            </button>
          </div>
        </div>

        {/* Quick Telemetry Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4 mt-6 pt-6 border-t border-zinc-800/80 font-mono text-xs">
          <div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-0.5">Harmonic Resonance</div>
            <div className={`text-base font-bold ${isHarmonicLocked ? 'text-emerald-400' : 'text-amber-400'}`}>
              {harmonicFreq.toFixed(2)} Hz
            </div>
            <div className="text-[10px] text-zinc-500">{isHarmonicLocked ? 'Phase Locked · 0.00% Drift' : 'Tuning Drift Detected'}</div>
          </div>

          <div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-0.5">Target Depth</div>
            <div className="text-base font-bold text-white">
              {penetrationDepth.toFixed(2)} m
            </div>
            <div className="text-[10px] text-zinc-500">Nominal 4.20 m · Regolith</div>
          </div>

          <div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-0.5">Coherence Metric</div>
            <div className="text-base font-bold text-cyan-400">
              {coherenceScore}%
            </div>
            <div className="text-[10px] text-zinc-500">Law 1+1=1 Conformance</div>
          </div>

          <div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-0.5">Active Waypoint</div>
            <div className="text-sm font-bold text-zinc-200 truncate">
              {currentWaypoint.id}
            </div>
            <div className="text-[10px] text-zinc-500">{currentWaypoint.date}</div>
          </div>

          <div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-0.5">Delta-V Budget</div>
            <div className="text-base font-bold text-zinc-200">
              {deltaVBudget} km/s
            </div>
            <div className="text-[10px] text-zinc-500">Hohmann Transfer</div>
          </div>

          <div>
            <div className="text-[10px] text-zinc-500 uppercase tracking-wider mb-0.5">Peak Aero Thermal</div>
            <div className="text-base font-bold text-amber-400">
              {thermalPeak} °C
            </div>
            <div className="text-[10px] text-zinc-500">{surfaceDecelG} G Max Deceleration</div>
          </div>
        </div>
      </div>

      {/* Main Interactive Work Area: Orbital Map & Subsurface Penetration Model */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Interactive Orbital Trajectory Canvas */}
        <div className="lg:col-span-7 bg-zinc-900/40 border border-zinc-800 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Orbit className="w-4 h-4 text-emerald-400" />
              <h3 className="font-mono font-bold text-sm text-zinc-200 uppercase tracking-wider">
                Hohmann Transfer Vector Geometry
              </h3>
            </div>

            <div className="flex items-center gap-2 font-mono text-xs">
              <button
                onClick={() => setIsPlaying(prev => !prev)}
                className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors cursor-pointer"
                title={isPlaying ? "Pause Transit" : "Resume Transit"}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
              </button>

              <select
                value={playbackSpeed}
                onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                className="bg-zinc-800 border border-zinc-700 text-zinc-300 rounded px-2 py-1 text-xs font-mono outline-none cursor-pointer"
              >
                <option value="0.5">0.5x</option>
                <option value="1">1.0x</option>
                <option value="2">2.0x</option>
                <option value="4">4.0x</option>
              </select>
            </div>
          </div>

          {/* SVG Orbital Map */}
          <div className="relative w-full aspect-[16/9] bg-zinc-950/80 rounded-lg border border-zinc-800/80 overflow-hidden flex items-center justify-center p-4">
            {/* Background Grid Lines */}
            <div className="absolute inset-0 bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:16px_16px] opacity-40 pointer-events-none" />

            <svg viewBox="0 0 600 360" className="w-full h-full select-none">
              <defs>
                <linearGradient id="orbitTransferGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.8" />
                  <stop offset="50%" stopColor="#10b981" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#f97316" stopOpacity="0.8" />
                </linearGradient>
                <radialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.8" />
                  <stop offset="50%" stopColor="#f59e0b" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#d97706" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Sun */}
              <circle cx="280" cy="180" r="28" fill="url(#sunGlow)" />
              <circle cx="280" cy="180" r="10" fill="#fbbf24" />
              <text x="280" y="202" fill="#d97706" fontSize="8" fontFamily="monospace" textAnchor="middle">SOL (1.0 AU)</text>

              {/* Earth Orbit (Blue) */}
              <ellipse cx="280" cy="180" rx="140" ry="90" fill="none" stroke="#2563eb" strokeWidth="1" strokeDasharray="3 3" opacity="0.4" />
              {/* Earth Node */}
              <circle cx="140" cy="180" r="7" fill="#3b82f6" />
              <text x="140" y="166" fill="#60a5fa" fontSize="9" fontFamily="monospace" textAnchor="middle">EARTH (1.00 AU)</text>

              {/* Mars Orbit (Red/Orange) */}
              <ellipse cx="280" cy="180" rx="230" ry="145" fill="none" stroke="#ea580c" strokeWidth="1" strokeDasharray="4 4" opacity="0.4" />
              {/* Mars Node */}
              <circle cx="510" cy="180" r="6" fill="#f97316" />
              <text x="510" y="166" fill="#fdba74" fontSize="9" fontFamily="monospace" textAnchor="middle">MARS (1.52 AU)</text>

              {/* Transfer Arc Path */}
              {/* Smooth Bezier connecting Earth (140, 180) curving outward through solar space to Mars (510, 180) */}
              <path
                d="M 140 180 C 140 80, 420 50, 510 180"
                fill="none"
                stroke="url(#orbitTransferGrad)"
                strokeWidth="2.5"
                strokeDasharray="4 2"
              />

              {/* Transit Marker interpolated along curve */}
              {(() => {
                // Approximate 2D point along the cubic bezier
                const t = transitProgress;
                const p0 = { x: 140, y: 180 };
                const p1 = { x: 140, y: 80 };
                const p2 = { x: 420, y: 50 };
                const p3 = { x: 510, y: 180 };

                const cx = Math.pow(1 - t, 3) * p0.x + 3 * Math.pow(1 - t, 2) * t * p1.x + 3 * (1 - t) * Math.pow(t, 2) * p2.x + Math.pow(t, 3) * p3.x;
                const cy = Math.pow(1 - t, 3) * p0.y + 3 * Math.pow(1 - t, 2) * t * p1.y + 3 * (1 - t) * Math.pow(t, 2) * p2.y + Math.pow(t, 3) * p3.y;

                return (
                  <g transform={`translate(${cx}, ${cy})`}>
                    <circle r="12" fill="#10b981" fillOpacity="0.2" className="animate-ping" />
                    <circle r="6" fill="#10b981" stroke="#ffffff" strokeWidth="1.5" />
                    {/* Directional Heading indicator */}
                    <line x1="0" y1="0" x2="10" y2="-4" stroke="#10b981" strokeWidth="2" />
                    <text x="12" y="-8" fill="#10b981" fontSize="9" fontFamily="monospace" fontWeight="bold">
                      VESSEL NEXUS ({(transitProgress * 100).toFixed(0)}%)
                    </text>
                  </g>
                );
              })()}

              {/* Waypoint Markers */}
              {waypoints.map((wp, idx) => {
                const t = wp.pos;
                const p0 = { x: 140, y: 180 };
                const p1 = { x: 140, y: 80 };
                const p2 = { x: 420, y: 50 };
                const p3 = { x: 510, y: 180 };

                const wx = Math.pow(1 - t, 3) * p0.x + 3 * Math.pow(1 - t, 2) * t * p1.x + 3 * (1 - t) * Math.pow(t, 2) * p2.x + Math.pow(t, 3) * p3.x;
                const wy = Math.pow(1 - t, 3) * p0.y + 3 * Math.pow(1 - t, 2) * t * p1.y + 3 * (1 - t) * Math.pow(t, 2) * p2.y + Math.pow(t, 3) * p3.y;

                const isReached = transitProgress >= wp.pos;

                return (
                  <g key={wp.id} transform={`translate(${wx}, ${wy})`}>
                    <circle r="3" fill={isReached ? "#10b981" : "#52525b"} stroke="#18181b" strokeWidth="1" />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Waypoint Scrubber */}
          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-zinc-400">
              <span className="text-zinc-500">TRANSIT PROGRESS SCRUBBER</span>
              <span className="text-emerald-400 font-bold">{(transitProgress * 100).toFixed(1)}% Completed</span>
            </div>

            <input
              type="range"
              min="0"
              max="1"
              step="0.005"
              value={transitProgress}
              onChange={(e) => setTransitProgress(parseFloat(e.target.value))}
              className="w-full accent-emerald-500 bg-zinc-800 rounded-lg h-2 cursor-pointer"
            />

            <div className="grid grid-cols-6 gap-1 pt-2 font-mono text-[10px]">
              {waypoints.map((wp) => (
                <button
                  key={wp.id}
                  onClick={() => setTransitProgress(wp.pos)}
                  className={`text-left p-1.5 rounded transition-all cursor-pointer ${
                    Math.abs(transitProgress - wp.pos) < 0.08
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  <div className="font-bold">{wp.id}</div>
                  <div className="truncate text-[9px] text-zinc-500">{wp.label.split('·')[0]}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Regolith Subsurface Strata Model */}
        <div className="lg:col-span-5 bg-zinc-900/40 border border-zinc-800 rounded-xl p-5 flex flex-col justify-between space-y-6">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-400" />
                <h3 className="font-mono font-bold text-sm text-zinc-200 uppercase tracking-wider">
                  Utopia Planitia Substrate Anchor
                </h3>
              </div>
              <span className="text-[10px] font-mono text-emerald-400">TARGET 4.2m NOMINAL</span>
            </div>

            {/* Visual Strata Column */}
            <div className="relative h-48 w-full bg-zinc-950 rounded-lg border border-zinc-800 overflow-hidden flex flex-col">
              {/* Layer 1: Surface Dust (0.0m - 0.8m) */}
              <div className="h-[15%] bg-amber-950/40 border-b border-amber-800/30 flex items-center justify-between px-3 text-[10px] font-mono text-amber-400">
                <span>SURFACE FE-OXIDE DUST (0.0m - 0.8m)</span>
                <span>ρ = 1.4 g/cm³</span>
              </div>

              {/* Layer 2: Porous Volcanic Basalt (0.8m - 2.8m) */}
              <div className="h-[35%] bg-zinc-900 border-b border-zinc-700/50 flex items-center justify-between px-3 text-[10px] font-mono text-zinc-400">
                <span>FRACTURED BASALT BED (0.8m - 2.8m)</span>
                <span>ρ = 2.8 g/cm³</span>
              </div>

              {/* Layer 3: Dense Permafrost Regolith (2.8m - 5.5m) - Target Zone */}
              <div className="h-[35%] bg-cyan-950/40 border-b border-cyan-800/40 flex items-center justify-between px-3 text-[10px] font-mono text-cyan-400 relative">
                <span className="font-bold">PERMAFROST RESIN MATRIX (2.8m - 5.5m)</span>
                <span>TARGET BED 4.2m</span>

                {/* Target Depth Line Marker */}
                <div 
                  className="absolute left-0 right-0 border-b-2 border-dashed border-emerald-400 z-10"
                  style={{ top: '40%' }} // approx 4.2m
                >
                  <span className="absolute right-2 -top-4 text-[9px] text-emerald-400 font-bold bg-zinc-950 px-1 rounded">
                    4.2m CANON TARGET
                  </span>
                </div>
              </div>

              {/* Layer 4: Cryogenic Silicate Bedrock (> 5.5m) */}
              <div className="h-[15%] bg-zinc-950 flex items-center justify-between px-3 text-[10px] font-mono text-zinc-500">
                <span>BASAL CRYOGENIC ROCK (&gt; 5.5m)</span>
                <span>ACOUSTIC REFLECTIVE</span>
              </div>

              {/* Real-time Dynamic Penetrator Head Indicator */}
              <motion.div 
                className="absolute left-1/2 -translate-x-1/2 w-8 h-4 bg-emerald-500 rounded-b-md flex items-center justify-center shadow-[0_0_15px_rgba(16,185,129,0.7)] z-20 pointer-events-none"
                animate={{
                  top: `${Math.min(92, Math.max(4, (penetrationDepth / 6.0) * 85))}%`
                }}
                transition={{ type: 'spring', damping: 20 }}
              >
                <div className="w-1.5 h-1.5 bg-zinc-950 rounded-full" />
              </motion.div>
            </div>
          </div>

          {/* Interactive Calibration Sliders */}
          <div className="space-y-4">
            {/* 1. Depth Slider */}
            <div>
              <div className="flex justify-between text-xs font-mono mb-1">
                <span className="text-zinc-400">PENETRATION DEPTH</span>
                <span className="text-emerald-400 font-bold">{penetrationDepth.toFixed(2)} m</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="6.0"
                step="0.05"
                value={penetrationDepth}
                onChange={(e) => setPenetrationDepth(parseFloat(e.target.value))}
                className="w-full accent-emerald-500 bg-zinc-800 rounded-lg h-2 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-mono text-zinc-600 mt-0.5">
                <span>0.5m Surface</span>
                <span className="text-emerald-500/80">4.20m Canon Target</span>
                <span>6.0m Deep Cryo</span>
              </div>
            </div>

            {/* 2. Carbonized Silica Mass Slider */}
            <div>
              <div className="flex justify-between text-xs font-mono mb-1">
                <span className="text-zinc-400">CARBONIZED SILICA MASS</span>
                <span className="text-cyan-400 font-bold">{silicaMass.toFixed(3)} kg</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="3.0"
                step="0.001"
                value={silicaMass}
                onChange={(e) => setSilicaMass(parseFloat(e.target.value))}
                className="w-full accent-cyan-500 bg-zinc-800 rounded-lg h-2 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-mono text-zinc-600 mt-0.5">
                <span>0.500 kg</span>
                <span className="text-cyan-400/80">1.618 kg (φ Ratio)</span>
                <span>3.000 kg</span>
              </div>
            </div>

            {/* 3. Harmonic Resonance Frequency Slider */}
            <div>
              <div className="flex justify-between text-xs font-mono mb-1">
                <span className="text-zinc-400">HARMONIC RESONANCE FREQ</span>
                <span className={`font-bold ${isHarmonicLocked ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {harmonicFreq.toFixed(2)} Hz
                </span>
              </div>
              <input
                type="range"
                min="410.00"
                max="440.00"
                step="0.01"
                value={harmonicFreq}
                onChange={(e) => setHarmonicFreq(parseFloat(e.target.value))}
                className="w-full accent-emerald-500 bg-zinc-800 rounded-lg h-2 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-mono text-zinc-600 mt-0.5">
                <span>410.00 Hz</span>
                <span className="text-emerald-400/80">426.88 Hz (Locked)</span>
                <span>440.00 Hz (Concert A)</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Harmonic Waveform Oscilloscope & Vector Alignment Strip */}
      <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-emerald-400" />
            <h3 className="font-mono font-bold text-sm text-zinc-200 uppercase tracking-wider">
              Harmonic Resonance Waveform & Coalescence Lock (1+1=1)
            </h3>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono">
            <span className="text-zinc-500">
              STATUS: <strong className={isHarmonicLocked ? 'text-emerald-400' : 'text-amber-400'}>
                {isHarmonicLocked ? 'HARMONIC LOCK CONFIRMED' : 'TUNING PHASE CORRECTION'}
              </strong>
            </span>
            <span className="text-zinc-600">|</span>
            <span className="text-zinc-400">Target Date: <strong>May 14, 2026</strong></span>
          </div>
        </div>

        {/* Oscilloscope Waveform Canvas */}
        <div className="w-full h-24 bg-zinc-950 rounded-lg border border-zinc-800/80 relative overflow-hidden flex items-center">
          <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 1000 100">
            <line x1="0" y1="50" x2="1000" y2="50" stroke="#27272a" strokeWidth="1" strokeDasharray="4 4" />
            
            {/* Primary Sine Wave */}
            <path
              d={(() => {
                const points = [];
                const freqFactor = (harmonicFreq / 426.88) * 6;
                for (let x = 0; x <= 1000; x += 5) {
                  const rad = (x / 1000) * Math.PI * 2 * freqFactor;
                  // If locked, cleanly align; if drifted, add jitter
                  const jitter = isHarmonicLocked ? 0 : Math.sin(x * 0.1) * 3;
                  const y = 50 + Math.sin(rad) * 32 + jitter;
                  points.push(`${x},${y.toFixed(1)}`);
                }
                return `M ${points.join(' L ')}`;
              })()}
              fill="none"
              stroke={isHarmonicLocked ? "#10b981" : "#f59e0b"}
              strokeWidth="2"
            />

            {/* Overtone Harmonic (1+1=1 Coalescent Wave) */}
            <path
              d={(() => {
                const points = [];
                const freqFactor = (harmonicFreq / 426.88) * 12;
                for (let x = 0; x <= 1000; x += 10) {
                  const rad = (x / 1000) * Math.PI * 2 * freqFactor;
                  const y = 50 + Math.cos(rad) * (isHarmonicLocked ? 12 : 20);
                  points.push(`${x},${y.toFixed(1)}`);
                }
                return `M ${points.join(' L ')}`;
              })()}
              fill="none"
              stroke="#06b6d4"
              strokeWidth="1"
              strokeOpacity={isHarmonicLocked ? 0.7 : 0.3}
            />
          </svg>

          <div className="absolute right-3 bottom-2 font-mono text-[10px] text-zinc-500 bg-zinc-950/80 px-2 py-0.5 rounded border border-zinc-800">
            Ψ = sin(2π · {harmonicFreq.toFixed(2)}t) · 1+1=1
          </div>
        </div>
      </div>

      {/* Firestore Trajectory Calibration Snapshots */}
      <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-400" />
            <h3 className="font-mono font-bold text-sm text-zinc-200 uppercase tracking-wider">
              Saved Calibration Presets (Firestore)
            </h3>
          </div>
          {!user && (
            <button
              onClick={() => void signInWithGoogle()}
              className="text-xs font-mono text-emerald-400 hover:text-emerald-300 underline cursor-pointer self-start sm:self-auto"
            >
              Sign in with Google to save & sync presets
            </button>
          )}
        </div>

        {user && (
          <form onSubmit={handleSaveSnapshot} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={snapshotLabel}
              onChange={(e) => setSnapshotLabel(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.SNAPSHOT_LABEL_MAX_LENGTH}
              placeholder="Preset label (e.g., Nominal Utopia Drop)"
              className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs font-mono text-zinc-200 placeholder:text-zinc-600 focus:border-emerald-500/50 outline-none"
            />
            <button
              type="submit"
              disabled={savingSnapshot}
              className="px-4 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 hover:bg-emerald-500/25 text-emerald-300 font-mono text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {savingSnapshot ? 'SAVING...' : 'SAVE PRESET'}
            </button>
          </form>
        )}

        {user && savedSnapshots.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {savedSnapshots.map((snap) => (
              <div
                key={snap.id}
                className="bg-zinc-950/70 border border-zinc-800 rounded-lg p-3 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => handleLoadSnapshot(snap)}
                  className="text-left min-w-0 flex-1 cursor-pointer group"
                >
                  <div className="text-xs font-mono font-bold text-zinc-200 group-hover:text-emerald-400 truncate transition-colors">
                    {snap.label}
                  </div>
                  <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
                    {snap.penetrationDepth.toFixed(1)}m · {snap.harmonicFreq.toFixed(2)} Hz · {snap.coherenceScore.toFixed(1)}%
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteSnapshot(snap.id)}
                  className="p-1.5 text-zinc-500 hover:text-red-400 transition-colors cursor-pointer"
                  title="Delete preset"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
export default MissionTrajectorySandbox;
