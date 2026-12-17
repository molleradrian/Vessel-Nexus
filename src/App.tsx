import React, { useState, useEffect, useRef, useCallback } from 'react';
import Terminal from './components/Terminal';
import ActionCard from './components/ActionCard';
import ProjectStatus from './components/ProjectStatus';
import ChronosViewer from './components/ChronosViewer';
import ProjectModal from './components/ProjectModal';
import { CANON_DATA, PROPOSED_ACTIONS } from './constants';
import { Analytics } from '@vercel/analytics/react';
import { AnimatePresence } from 'motion/react';
import { ProjectDetails } from './types';
import { RefreshCw, Play, Pause, FastForward, Activity, ShieldCheck, Cpu, SlidersHorizontal, Search, LogIn, LogOut, AlertTriangle, X } from 'lucide-react';
import { useFirebase } from './contexts/FirebaseContext';

import PhilosophyVisualizer from './components/PhilosophyVisualizer';
import DirectivesGrid from './components/DirectivesGrid';
import { InteractionProtocols } from './components/InteractionProtocols';
import { MemoryQuerySystem } from './components/MemoryQuerySystem';
import ObservXRepoSnapshot from './components/ObservXRepoSnapshot';
import FeedbackTestingMechanics from './components/FeedbackTestingMechanics';
import AetheriumBackground from './components/AetheriumBackground';
import { GoogleDriveExplorer } from './components/GoogleDriveExplorer';
import { AetheriumCoreAI } from './components/AetheriumCoreAI';
import { AetheriumForceGraph } from './components/AetheriumForceGraph';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { TermTooltip } from './components/TermTooltip';
import { SystemEventLog, LogEvent } from './components/SystemEventLog';
import { AetherPulseResonanceGraph } from './components/AetherPulseResonanceGraph';
import { MissionSuccessProbabilityChart } from './components/MissionSuccessProbabilityChart';
import { SystemHealthMonitor, HealthData, CPU_WARNING_THRESHOLD, MEMORY_WARNING_THRESHOLD } from './components/SystemHealthMonitor';
import { MissionTrajectorySandbox } from './components/MissionTrajectorySandbox';
import { CyberneticOperationsConsole } from './components/CyberneticOperationsConsole';
import { SignInModal } from './components/SignInModal';
import { Day2ActionChecklist } from './components/Day2ActionChecklist';
import { downloadTelemetryAndLogsCsv } from './utils/exportTelemetryCsv';
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, BLUEPRINT_LIMITS } from './firebase';

type AppView = 'nexus' | 'trajectory_sandbox' | 'observx_repo' | 'observx_progression' | 'google_drive' | 'aetherium_core';

const DAY2_STORAGE_KEY = 'vessel-nexus-day2-completed-v1';

const App: React.FC = () => {
  const [bootComplete, setBootComplete] = useState(false);
  const [timeLeft, setTimeLeft] = useState<{d: number, h: number, m: number, s: number} | null>(null);
  const [selectedProject, setSelectedProject] = useState<{name: string, data: ProjectDetails} | null>(null);
  const [activeView, setActiveView] = useState<AppView>('nexus');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isConsoleHudOpen, setIsConsoleHudOpen] = useState(false);
  const [isSignInOpen, setIsSignInOpen] = useState(false);
  const [pendingDirective, setPendingDirective] = useState<any>(null);
  const { user, authReady, authLoading, authError, clearAuthError, logout } = useFirebase();

  const [completedDay2Ids, setCompletedDay2Ids] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(DAY2_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });

  // Sync Day 2 action checklist progress with Firestore when signed in with verified email
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      return;
    }

    const docPath = `users/${user.uid}/progress/day2_actions`;
    const progressRef = doc(db, 'users', user.uid, 'progress', 'day2_actions');

    const unsubscribe = onSnapshot(
      progressRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const remoteIds: string[] = Array.isArray(data.completedActionIds)
            ? data.completedActionIds.filter((id): id is string => typeof id === 'string')
            : [];
          setCompletedDay2Ids(remoteIds);
          localStorage.setItem(DAY2_STORAGE_KEY, JSON.stringify(remoteIds));
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, docPath);
      }
    );

    return () => unsubscribe();
  }, [authReady, user]);

  const handleSetCompletedDay2Ids = useCallback(
    (nextIds: string[]) => {
      const sanitized = Array.from(new Set(nextIds))
        .map((id) => (typeof id === 'string' ? id.trim().slice(0, BLUEPRINT_LIMITS.TASK_ID_MAX_LENGTH) : ''))
        .filter((id) => id.length >= 1)
        .slice(0, BLUEPRINT_LIMITS.COMPLETED_TASKS_MAX_ITEMS);

      setCompletedDay2Ids(sanitized);
      localStorage.setItem(DAY2_STORAGE_KEY, JSON.stringify(sanitized));

      if (user && user.emailVerified) {
        const docPath = `users/${user.uid}/progress/day2_actions`;
        setDoc(
          doc(db, 'users', user.uid, 'progress', 'day2_actions'),
          {
            userId: user.uid,
            completedActionIds: sanitized,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch((error) => {
          handleFirestoreError(error, OperationType.WRITE, docPath);
        });
      }
    },
    [user]
  );

  const handleToggleDay2ActionCard = useCallback(
    (action: (typeof PROPOSED_ACTIONS)[number]) => {
      const nextSet = new Set(completedDay2Ids);
      const isDone = nextSet.has(action.id);
      const milestoneIds = [`${action.id}-1`, `${action.id}-2`, `${action.id}-3`];

      if (isDone) {
        nextSet.delete(action.id);
        milestoneIds.forEach((m) => nextSet.delete(m));
        addLogEvent('action', `Reopened Day 2 action "${action.title}"`, action.id);
      } else {
        nextSet.add(action.id);
        milestoneIds.forEach((m) => nextSet.add(m));
        addLogEvent('action', `Accomplished Day 2 action "${action.title}"`, action.id);
      }

      handleSetCompletedDay2Ids(Array.from(nextSet));
    },
    [completedDay2Ids, handleSetCompletedDay2Ids]
  );

  // Global Keyboard Shortcuts (Cmd/Ctrl+K Search, F for Cybernetic HUD, Space for ACO)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInput = activeEl?.tagName === 'INPUT' || activeEl?.tagName === 'TEXTAREA' || activeEl?.getAttribute('contenteditable') === 'true';

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(prev => !prev);
        return;
      }

      if (e.key === 'Escape') {
        if (isSignInOpen) {
          setIsSignInOpen(false);
          return;
        }
        if (isConsoleHudOpen) {
          setIsConsoleHudOpen(false);
        }
        return;
      }

      if (isSignInOpen) return;

      // HUD Toggle shortcut: F key (when not typing in an input)
      if (e.key.toLowerCase() === 'f' && !isInput && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setIsConsoleHudOpen(prev => !prev);
        return;
      }

      // ACO Toggle shortcut: Space key (when not typing in an input)
      if (e.code === 'Space' && !isInput && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setAutoCycleOps(prev => !prev);
        return;
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isConsoleHudOpen, isSignInOpen]);

  // Auto Cycle Operations (ACO) State & System Event Log
  const [autoCycleOps, setAutoCycleOps] = useState<boolean>(false);
  const [cycleDuration, setCycleDuration] = useState<number>(12); // seconds per view cycle
  const [cycleCountdown, setCycleCountdown] = useState<number>(12);
  const [cycleCount, setCycleCount] = useState<number>(1);
  const [autoRotateViews, setAutoRotateViews] = useState<boolean>(true);
  const [eventLogs, setEventLogs] = useState<LogEvent[]>([]);

  const addLogEvent = (type: LogEvent['type'], message: string, code?: string) => {
    const now = new Date();
    const timeStr = now.toTimeString().split(' ')[0];
    const newLog: LogEvent = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: timeStr,
      type,
      message,
      code
    };
    setEventLogs(prev => [...prev.slice(-49), newLog]);
  };

  const viewOrder: AppView[] = [
    'nexus', 
    'trajectory_sandbox',
    'observx_repo', 
    'observx_progression', 
    'google_drive', 
    'aetherium_core'
  ];

  const handleDispatchDirective = (directive: any) => {
    setPendingDirective(directive);
    setActiveView('aetherium_core');
    addLogEvent('action', `Dispatched directive "${directive.title}" to Aetherium Core AI`, 'DIRECTIVE_DISPATCH');
  };

  const cyclePhases = [
    { name: 'COALESCENCE_RESONANCE_AUDIT', label: 'Coalescence Resonance Audit' },
    { name: 'SOVEREIGN_NODE_PULSE', label: 'Sovereign Node Pulse Check' },
    { name: 'MEMORY_SYNC_VALIDATION', label: 'Memory Sync & Canon Validation' },
    { name: 'PHONON_FIELD_SWEEP', label: 'Phonon Field Harmonic Sweep' },
    { name: 'VESSEL_DIRECTIVE_SYNC', label: 'Vessel Directive Sync' }
  ];

  const currentPhase = cyclePhases[(cycleCount - 1) % cyclePhases.length];
  const latestHealthRef = useRef<HealthData | null>(null);
  const [latestHealth, setLatestHealth] = useState<HealthData | null>(null);
  const thresholdAlertStateRef = useRef<{ cpu: boolean; memory: boolean }>({ cpu: false, memory: false });

  const handleTelemetryUpdate = useCallback((snapshot: HealthData) => {
    latestHealthRef.current = snapshot;
    setLatestHealth(snapshot);

    const cpuBreached = snapshot.cpu.loadPercent > CPU_WARNING_THRESHOLD;
    if (cpuBreached && !thresholdAlertStateRef.current.cpu) {
      addLogEvent(
        'system',
        `CPU load warning triggered (${snapshot.cpu.loadPercent}% exceeds ${CPU_WARNING_THRESHOLD}% threshold)`,
        'CPU_WARN'
      );
    }
    thresholdAlertStateRef.current.cpu = cpuBreached;

    const memBreached = snapshot.memory.percent > MEMORY_WARNING_THRESHOLD;
    if (memBreached && !thresholdAlertStateRef.current.memory) {
      addLogEvent(
        'system',
        `Memory spike warning triggered (${snapshot.memory.percent}% exceeds ${MEMORY_WARNING_THRESHOLD}% threshold)`,
        'MEM_WARN'
      );
    }
    thresholdAlertStateRef.current.memory = memBreached;
  }, []);

  const handleExportTelemetryCsv = () => {
    const filename = downloadTelemetryAndLogsCsv({
      logs: eventLogs,
      health: latestHealthRef.current,
      operational: {
        activeView,
        autoCycleOps,
        cycleCount,
        cycleCountdown,
        cycleDuration,
        currentPhase,
        timeLeft,
      },
    });
    addLogEvent('action', `Exported SystemEventLog (${eventLogs.length} events) & telemetry to ${filename}`, 'CSV_EXPORT');
  };

  // Boot Event Log
  useEffect(() => {
    if (bootComplete) {
      addLogEvent('system', 'Vessel Nexus Boot Complete • Immutable Aetherium Sync Active', 'BOOT_001');
    }
  }, [bootComplete]);

  // Log ACO Toggle & Phase Shift
  useEffect(() => {
    if (autoCycleOps) {
      addLogEvent('system', `Auto Cycle Operations ENABLED (${cycleDuration}s interval)`, 'ACO_START');
      addLogEvent('phase', `Phase Shifted to ${currentPhase.name} (${currentPhase.label})`, currentPhase.name);
    } else if (bootComplete) {
      addLogEvent('system', 'Auto Cycle Operations PAUSED', 'ACO_PAUSE');
    }
  }, [autoCycleOps]);

  // Log Phase Shift when cycleCount advances
  useEffect(() => {
    if (!autoCycleOps || cycleCount === 1) return;
    const phase = cyclePhases[(cycleCount - 1) % cyclePhases.length];
    addLogEvent('phase', `Phase Shifted to ${phase.name} (${phase.label})`, phase.name);
  }, [cycleCount]);

  // Auto Cycle Operations Interval Loop
  useEffect(() => {
    if (!autoCycleOps) return;

    const timer = setInterval(() => {
      setCycleCountdown(prev => {
        if (prev <= 1) {
          if (autoRotateViews) {
            setActiveView(currentView => {
              const currentIndex = viewOrder.indexOf(currentView);
              const nextIndex = (currentIndex + 1) % viewOrder.length;
              const nextView = viewOrder[nextIndex];
              addLogEvent('view', `Auto-rotated interface view to ${nextView.toUpperCase()}`, 'VIEW_ROTATE');
              return nextView;
            });
          }
          setCycleCount(c => c + 1);
          return cycleDuration;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [autoCycleOps, cycleDuration, autoRotateViews]);

  const handleNextCycle = () => {
    if (autoRotateViews) {
      setActiveView(currentView => {
        const currentIndex = viewOrder.indexOf(currentView);
        const nextIndex = (currentIndex + 1) % viewOrder.length;
        const nextView = viewOrder[nextIndex];
        addLogEvent('view', `Manual fast-forward view shift to ${nextView.toUpperCase()}`, 'VIEW_SHIFT');
        return nextView;
      });
    }
    setCycleCount(c => c + 1);
    setCycleCountdown(cycleDuration);
    addLogEvent('action', `Manual ACO trigger executed (Cycle #${cycleCount + 1})`, 'ACO_TRIGGER');
  };

  useEffect(() => {
    const target = new Date(CANON_DATA.mission_vector.target_date).getTime();

    const updateTimer = () => {
      const now = new Date().getTime();
      const distance = target - now;

      if (distance < 0) {
        setTimeLeft(null);
      } else {
        setTimeLeft({
          d: Math.floor(distance / (1000 * 60 * 60 * 24)),
          h: Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
          m: Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60)),
          s: Math.floor((distance % (1000 * 60)) / 1000)
        });
      }
    };

    const timer = setInterval(updateTimer, 1000);
    updateTimer(); // Initial call

    return () => clearInterval(timer);
  }, []);

  return (
    <div className="min-h-screen bg-[#090a0f] text-slate-200 selection:bg-emerald-500/30 relative overflow-hidden">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <AetheriumBackground />
      
      {!bootComplete && (
        <Terminal onComplete={() => setBootComplete(true)} />
      )}

      {/* Main Interface */}
      <div
        aria-hidden={!bootComplete}
        className={`
          transition-opacity duration-1000
          ${bootComplete ? 'opacity-100' : 'opacity-0 pointer-events-none'}
        `}
      >
        {/* Header */}
        <header className="border-b border-[#1e293b] bg-[#090a0f]/90 backdrop-blur-md sticky top-0 z-40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 md:py-0 md:h-16 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3 shrink-0">
              <div className="w-2.5 h-2.5 rounded-sm bg-[#10b981]" />
              <h1 className="text-lg font-bold font-mono tracking-tight text-slate-100 whitespace-nowrap">
                VESSEL<span className="text-slate-600 mx-1.5">/</span>NEXUS
              </h1>
            </div>

            {/* View Selector Navigation */}
            <nav aria-label="Primary sections" className="flex items-center gap-1 bg-[#090d11] border border-[#1e293b] p-1 rounded-lg font-mono text-xs max-w-full overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveView('nexus')}
                aria-current={activeView === 'nexus' ? 'page' : undefined}
                className={`px-3 py-1.5 text-[11px] rounded-md transition-all font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'nexus'
                    ? 'bg-emerald-500/12 text-[#34d399] border border-[#10b981]'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                NEXUS CONSOLE
              </button>
              <button
                type="button"
                onClick={() => setActiveView('trajectory_sandbox')}
                aria-current={activeView === 'trajectory_sandbox' ? 'page' : undefined}
                className={`px-3 py-1.5 text-[11px] rounded-md transition-all font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'trajectory_sandbox'
                    ? 'bg-emerald-500/12 text-[#34d399] border border-[#10b981]'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                TRAJECTORY SANDBOX
              </button>
              <button
                type="button"
                onClick={() => setActiveView('observx_repo')}
                aria-current={activeView === 'observx_repo' ? 'page' : undefined}
                className={`px-3 py-1.5 text-[11px] rounded-md transition-all font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'observx_repo'
                    ? 'bg-emerald-500/12 text-[#34d399] border border-[#10b981]'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                REPOS SNAPSHOT
              </button>
              <button
                type="button"
                onClick={() => setActiveView('observx_progression')}
                aria-current={activeView === 'observx_progression' ? 'page' : undefined}
                className={`px-3 py-1.5 text-[11px] rounded-md transition-all font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'observx_progression'
                    ? 'bg-emerald-500/12 text-[#34d399] border border-[#10b981]'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                FEEDBACK & PROGRESS
              </button>
              <button
                type="button"
                onClick={() => setActiveView('google_drive')}
                aria-current={activeView === 'google_drive' ? 'page' : undefined}
                className={`px-3 py-1.5 text-[11px] rounded-md transition-all font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'google_drive'
                    ? 'bg-emerald-500/12 text-[#34d399] border border-[#10b981]'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                GOOGLE DRIVE
              </button>
              <button
                type="button"
                onClick={() => setActiveView('aetherium_core')}
                aria-current={activeView === 'aetherium_core' ? 'page' : undefined}
                className={`px-3 py-1.5 text-[11px] rounded-md transition-all font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'aetherium_core'
                    ? 'bg-emerald-500/12 text-[#34d399] border border-[#10b981]'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                AETHERIUM AI CORE
              </button>
            </nav>

            <div className="flex items-center gap-2.5 text-xs font-mono text-slate-400 shrink-0">
              <button
                type="button"
                onClick={() => setIsConsoleHudOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={isConsoleHudOpen}
                aria-label="Open Cybernetic Operations Console HUD (Shortcut F)"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d131a] border border-[#1e293b] hover:border-[#10b981] hover:text-[#34d399] text-slate-300 transition-all font-mono text-xs cursor-pointer whitespace-nowrap shrink-0"
                title="Toggle Cybernetic Full-Screen Operations Console (F)"
              >
                <Cpu className="w-3.5 h-3.5 text-[#10b981]" aria-hidden="true" />
                <span className="hidden sm:inline">HUD</span>
                <span className="text-[10px] text-slate-500" aria-hidden="true">F</span>
              </button>

              <button
                type="button"
                onClick={() => setIsSearchOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={isSearchOpen}
                aria-label="Search Canon records, philosophy, directives, and projects (Shortcut Command or Control plus K)"
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0d131a] border border-[#1e293b] hover:border-[#10b981] hover:text-[#34d399] text-slate-300 transition-all font-mono text-xs cursor-pointer whitespace-nowrap shrink-0"
                title="Search Canon records, philosophy, directives, projects (Cmd/Ctrl + K)"
              >
                <Search className="w-3.5 h-3.5 text-[#10b981]" aria-hidden="true" />
                <span className="hidden sm:inline">Search</span>
                <span className="text-[10px] text-slate-500" aria-hidden="true">⌘K</span>
              </button>

              <button
                type="button"
                onClick={() => setAutoCycleOps(!autoCycleOps)}
                aria-pressed={autoCycleOps}
                aria-label={autoCycleOps ? 'Pause Auto Cycle Operations' : 'Enable Auto Cycle Operations'}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-mono transition-all border cursor-pointer whitespace-nowrap shrink-0 ${
                  autoCycleOps
                    ? 'bg-emerald-500/12 text-[#34d399] border-[#10b981]'
                    : 'bg-[#0d131a] text-slate-400 border-[#1e293b] hover:text-slate-100 hover:border-slate-600'
                }`}
                title="Toggle Autonomous Operational Cycling (Space)"
              >
                {autoCycleOps ? (
                  <>
                    <RefreshCw className="w-3 h-3 animate-spin text-[#10b981]" aria-hidden="true" />
                    <span>ACO ACTIVE</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 text-[#d99b38]" aria-hidden="true" />
                    <span>AUTO CYCLE</span>
                  </>
                )}
              </button>

              {user ? (
                <div className="flex items-center gap-2 pl-2 border-l border-[#1e293b]">
                  <button
                    type="button"
                    onClick={() => setIsSignInOpen(true)}
                    aria-haspopup="dialog"
                    aria-expanded={isSignInOpen}
                    aria-label="Inspect operator session and cloud sync status"
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0d131a] border border-[#1e293b] hover:border-[#10b981] text-slate-200 transition-all text-[11px] cursor-pointer whitespace-nowrap shrink-0"
                    title={user.email || 'Operator Session'}
                  >
                    <span className="w-2 h-2 rounded-full bg-[#10b981]" aria-hidden="true" />
                    <span className="max-w-[120px] truncate">{user.displayName || user.email}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const label = user.email || user.displayName || 'Operator';
                      void logout().then(() => {
                        addLogEvent('system', `Operator signed out (${label})`, 'AUTH_SIGNOUT');
                      });
                    }}
                    disabled={authLoading}
                    aria-label="Sign out of operator account"
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0d131a] border border-[#1e293b] hover:border-[#991b1b] hover:text-[#f87171] text-slate-400 transition-all text-xs cursor-pointer whitespace-nowrap shrink-0"
                    title="Sign out of Operator Account"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">SIGN OUT</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsSignInOpen(true)}
                  disabled={authLoading}
                  aria-haspopup="dialog"
                  aria-expanded={isSignInOpen}
                  aria-label="Open Google Sign-In dialog for optional cloud sync"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/12 border border-[#10b981] hover:bg-emerald-500/20 text-[#34d399] transition-all text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  title="Sign in with Google to sync Vessel Nexus data to Firestore"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{authLoading ? 'CONNECTING...' : 'SIGN IN'}</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Auto Cycle Operations (ACO) Live HUD Console */}
        <AnimatePresence>
          {autoCycleOps && (
            <div className="bg-[#090d11]/95 border-b border-[#1e293b] text-xs font-mono py-2.5 px-4 backdrop-blur-md sticky top-16 z-30">
              <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 bg-[#0d131a] border border-[#10b981]/50 text-[#34d399] px-2.5 py-1 rounded-md">
                    <Activity className="w-3.5 h-3.5 text-[#10b981]" />
                    <span className="font-bold">CYCLE #{String(cycleCount).padStart(3, '0')}</span>
                  </div>
                  <div className="text-slate-300">
                    <span className="text-slate-500">PHASE:</span>{' '}
                    <span className="text-[#34d399] font-semibold">{currentPhase.name}</span>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2 text-slate-400">
                    <span>VIEW:</span>
                    <span className="text-slate-100 font-bold uppercase">{activeView.replace('_', ' ')}</span>
                  </div>

                  {/* Countdown Timer Meter */}
                  <div className="flex items-center gap-2 bg-[#0d131a] border border-[#1e293b] px-2.5 py-1 rounded-md">
                    <span className="text-slate-500">NEXT:</span>
                    <span className="text-[#10b981] font-bold tabular-nums">{cycleCountdown}s</span>
                    <div className="w-16 h-1 bg-[#1e293b] rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-[#10b981] transition-all duration-1000 ease-linear"
                        style={{ width: `${(cycleCountdown / cycleDuration) * 100}%` }}
                      />
                    </div>
                  </div>

                  {/* ACO Options & Manual Controls */}
                  <div className="flex items-center gap-1.5 border-l border-[#1e293b] pl-3">
                    <button
                      type="button"
                      onClick={() => setAutoRotateViews(!autoRotateViews)}
                      aria-pressed={autoRotateViews}
                      className={`px-2 py-1 rounded text-[10px] transition-colors border cursor-pointer ${
                        autoRotateViews 
                          ? 'bg-emerald-500/12 text-[#34d399] border-[#10b981]' 
                          : 'bg-[#0d131a] text-slate-400 border-[#1e293b]'
                      }`}
                      title="Toggle view auto rotation during operational cycle"
                    >
                      {autoRotateViews ? 'ROTATE VIEWS' : 'LOCK VIEW'}
                    </button>

                    <button
                      type="button"
                      onClick={handleNextCycle}
                      aria-label="Skip to next operational cycle"
                      className="p-1 rounded bg-[#0d131a] border border-[#1e293b] hover:border-slate-600 text-slate-300 transition-colors cursor-pointer"
                      title="Skip to Next Operational Cycle"
                    >
                      <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setAutoCycleOps(false)}
                      aria-label="Halt Auto Cycle Operations"
                      className="p-1 rounded badge-immutable hover:bg-red-500/20 transition-colors cursor-pointer"
                      title="Halt Auto Cycle Operations"
                    >
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </AnimatePresence>

        <main id="main-content" tabIndex={-1} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 focus:outline-none">
          {authError && (
            <div
              role="alert"
              className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-xs font-mono text-amber-200"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-amber-300">Optional cloud sign-in notice</p>
                  <p className="text-slate-300 mt-0.5">
                    {authError} All public Vessel Nexus dashboards, telemetry, and tools remain accessible in guest mode.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearAuthError}
                aria-label="Dismiss sign-in notice"
                className="p-1 rounded text-amber-300/70 hover:text-amber-100 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {activeView === 'nexus' && (
            <div className="space-y-12">
          
          {/* Mission Status Section */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Primary Vector (.nexus-dashboard) */}
            <div className="lg:col-span-2 nexus-dashboard rounded-xl p-5 sm:p-6 relative overflow-hidden flex flex-col justify-between">
               <div className="relative z-10 mb-6">
                 <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <span className="text-xs font-mono font-semibold text-[#10b981] tracking-wider uppercase">
                      PRIMARY OBJECTIVE
                    </span>
                    <span className={`text-[10px] font-mono font-bold tracking-widest uppercase flex items-center gap-1.5 ${
                        CANON_DATA.mission_vector.status.includes('Locked') 
                        ? 'badge-immutable' 
                        : 'px-2.5 py-1 rounded-md bg-emerald-500/12 border border-[#10b981] text-[#34d399]'
                    }`}>
                        {CANON_DATA.mission_vector.status.includes('Locked') && (
                             <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                        )}
                        {CANON_DATA.mission_vector.status}
                    </span>
                 </div>
                 
                 <div className="space-y-4">
                    <div>
                        <h2 className="text-2xl md:text-3xl font-bold text-slate-50 mb-2 tracking-tight" style={{ textWrap: 'balance' }}>
                          {CANON_DATA.mission_vector.primary_objective.split('—')[0]}
                        </h2>
                        <p className="text-slate-400 max-w-2xl text-sm leading-relaxed">
                          {CANON_DATA.mission_vector.primary_objective.split('—')[1]}
                        </p>
                    </div>
                    
                    <div className="slate-panel rounded-lg px-4 py-3">
                        <span className="text-[10px] font-mono text-[#d99b38] uppercase tracking-wider block mb-1">Strategic Vector</span>
                        <p className="text-xs text-slate-300 leading-relaxed">
                            {CANON_DATA.mission_vector.strategic_goal}
                        </p>
                    </div>
                 </div>
               </div>

               {/* Countdown Grid (.countdown-grid & .timer-box) */}
               <div className="relative z-10 space-y-3" aria-label="Target mission countdown" aria-live="off">
                 <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
                    <div className="timer-box text-center">
                        <div className="text-2xl sm:text-3xl font-mono font-bold text-[#10b981] tabular-nums">{timeLeft?.d || 0}</div>
                        <div className="text-[10px] text-slate-400 font-mono tracking-widest mt-1">DAYS</div>
                    </div>
                    <div className="timer-box text-center">
                        <div className="text-2xl sm:text-3xl font-mono font-bold text-[#10b981] tabular-nums">{timeLeft?.h || 0}</div>
                        <div className="text-[10px] text-slate-400 font-mono tracking-widest mt-1">HOURS</div>
                    </div>
                    <div className="timer-box text-center">
                        <div className="text-2xl sm:text-3xl font-mono font-bold text-[#10b981] tabular-nums">{timeLeft?.m || 0}</div>
                        <div className="text-[10px] text-slate-400 font-mono tracking-widest mt-1">MINS</div>
                    </div>
                    <div className="timer-box text-center">
                        <div className="text-2xl sm:text-3xl font-mono font-bold text-[#34d399] tabular-nums">{timeLeft?.s || 0}</div>
                        <div className="text-[10px] text-[#34d399]/80 font-mono tracking-widest mt-1">SECS</div>
                    </div>
                 </div>
                 <div className="flex flex-wrap justify-between items-center border-t border-[#1e293b] pt-3 gap-2">
                     <div className="text-xs font-mono text-slate-400">
                        TARGET: <span className="text-slate-100 font-semibold">{CANON_DATA.mission_vector.target_date}</span>
                     </div>
                     <div className="text-xs font-mono text-slate-400">
                        LOCATION: <span className="text-[#d99b38] font-semibold">UTOPIA PLANITIA</span>
                        <span className="text-slate-600 mx-1.5">·</span>
                        <span className="text-slate-300">{CANON_DATA.mission_vector.coordinates}</span>
                     </div>
                 </div>
               </div>
            </div>

            {/* System Parameters */}
            <div className="nexus-dashboard rounded-xl p-5 sm:p-6 flex flex-col justify-between">
               <div>
                  <h3 className="text-xs font-mono font-bold text-slate-200 uppercase tracking-widest mb-5 pb-3 border-b border-[#1e293b]">
                    System Parameters
                  </h3>
                  
                  <div className="space-y-4">
                    <div>
                        <span className="text-[10px] font-mono text-slate-500 uppercase block mb-1.5">Active Nodes</span>
                        <div className="text-xs font-mono text-slate-300 flex items-center flex-wrap gap-x-2 gap-y-1">
                            {CANON_DATA.active_nodes.map((node, idx) => (
                              <React.Fragment key={node}>
                                <span className="text-slate-200 font-medium">{node}</span>
                                {idx < CANON_DATA.active_nodes.length - 1 && (
                                  <span className="text-slate-600" aria-hidden="true">·</span>
                                )}
                              </React.Fragment>
                            ))}
                        </div>
                    </div>
                    
                    <div className="slate-panel rounded-lg p-3">
                        <span className="text-[10px] font-mono text-slate-500 uppercase block mb-1">Core Construct</span>
                        <p className="text-xs text-[#34d399] font-mono font-bold">{CANON_DATA.philosophy.core_construct}</p>
                    </div>

                    <div className="slate-panel rounded-lg p-3">
                        <span className="text-[10px] font-mono text-slate-500 uppercase block mb-1">Current Law</span>
                        <p className="text-xs text-[#d99b38] font-mono font-semibold">{CANON_DATA.philosophy.current_law}</p>
                    </div>
                  </div>
               </div>

               <div className="mt-6 pt-4 border-t border-[#1e293b]">
                 <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-slate-500">VERSION</span>
                    <span className="text-slate-300">{CANON_DATA.meta.version}</span>
                 </div>
               </div>
            </div>
          </section>

          {/* Philosophy Section */}
          <section>
             <div className="flex items-center justify-between mb-6 pb-3 border-b border-[#1e293b]">
               <h2 className="text-xl font-bold text-slate-100 tracking-tight">
                 Axiomatic Philosophy
               </h2>
               <span className="text-xs font-mono text-slate-400 hidden sm:block">
                  {CANON_DATA.philosophy.equation} <span className="text-slate-600 mx-1">·</span> Beyond Symmetry
               </span>
             </div>
             <PhilosophyVisualizer />
          </section>

          {/* Core Directives */}
          <section>
             <div className="flex items-center justify-between mb-6 pb-3 border-b border-[#1e293b]">
               <h2 className="text-xl font-bold text-slate-100 tracking-tight">
                 Core Directives
               </h2>
               <span className="text-xs font-mono text-slate-500 hidden sm:block">
                 Vessel Nexus Governance
               </span>
             </div>
             <DirectivesGrid 
               directives={CANON_DATA.directives} 
               onDispatchDirective={handleDispatchDirective}
             />
          </section>

          {/* Interactive Force-Directed Topology Graph */}
          <section>
             <AetheriumForceGraph 
               eventLogs={eventLogs} 
               onTriggerEvent={addLogEvent} 
             />
          </section>

          {/* Interaction Protocols */}
          <section>
             <div className="flex items-center justify-between mb-6 pb-3 border-b border-[#1e293b]">
               <h2 className="text-xl font-bold text-slate-100 tracking-tight">
                 Interaction Protocols
               </h2>
               <span className="text-xs font-mono text-slate-500 hidden sm:block">
                 canon_sync.json
               </span>
             </div>
             <InteractionProtocols />
          </section>

          {/* Memory Query Node */}
          <section>
             <MemoryQuerySystem />
          </section>

          {/* High Leverage Actions */}
          <section className="space-y-6">
             <div className="flex items-center justify-between mb-6 pb-3 border-b border-[#1e293b]">
               <h2 className="text-xl font-bold text-slate-100 tracking-tight">
                 Day 2: High Leverage Actions
               </h2>
               <span className="text-xs font-mono text-slate-500 hidden sm:block">
                 Vessel Nexus Analysis
               </span>
             </div>
             
             <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
               {PROPOSED_ACTIONS.map(action => (
                 <ActionCard
                   key={action.id}
                   action={action}
                   isCompleted={completedDay2Ids.includes(action.id)}
                   onToggleComplete={handleToggleDay2ActionCard}
                 />
               ))}
             </div>

             <Day2ActionChecklist
               completedIds={completedDay2Ids}
               onSetCompletedIds={handleSetCompletedDay2Ids}
               onAddLog={addLogEvent}
               onOpenTrajectorySandbox={() => setActiveView('trajectory_sandbox')}
               onOpenSignIn={() => setIsSignInOpen(true)}
             />
          </section>

          {/* Data Visualization / Chronos Stub */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2">
              <div className="flex items-center justify-between mb-4">
                 <h2 className="text-lg font-bold text-slate-100">Chronos Viewer <span className="text-[#10b981] font-mono text-xs ml-2">ACTIVE FEED</span></h2>
                 <span className="text-xs font-mono text-slate-500">Phonon Tax Estimate</span>
              </div>
              <div className="h-72 md:h-80 w-full">
                 <ChronosViewer />
              </div>
            </div>

            {/* Project Stack */}
            <div className="space-y-4">
               <h2 className="text-lg font-bold text-slate-100 mb-4">Active Projects</h2>
               <div className="space-y-3 h-72 md:h-80 overflow-y-auto pr-2 custom-scrollbar">
                  {Object.entries(CANON_DATA.projects).map(([key, data]) => (
                    <ProjectStatus 
                      key={key} 
                      name={key} 
                      data={data} 
                      onClick={() => setSelectedProject({name: key, data})} 
                    />
                  ))}
               </div>
            </div>
          </section>

          {/* Mission Success Probability Dashboard (Recharts) */}
          <section>
            <MissionSuccessProbabilityChart
              health={latestHealth}
              completedActionsCount={
                PROPOSED_ACTIONS.filter((action) => completedDay2Ids.includes(action.id)).length
              }
              totalActionsCount={PROPOSED_ACTIONS.length}
              completedMilestonesCount={completedDay2Ids.length}
              autoCycleOps={autoCycleOps}
              cycleCount={cycleCount}
              eventLogsCount={eventLogs.length}
              onAddLog={addLogEvent}
            />
          </section>

          {/* Real-time Aether-Pulse Resonance Graph (Recharts) */}
          <section>
            <AetherPulseResonanceGraph />
          </section>

        </div>
      )}

          {activeView === 'trajectory_sandbox' && (
            <MissionTrajectorySandbox 
              onDispatchToAgent={handleDispatchDirective}
              onAddLog={addLogEvent}
            />
          )}

          {activeView === 'observx_repo' && (
            <ObservXRepoSnapshot />
          )}

          {activeView === 'observx_progression' && (
            <FeedbackTestingMechanics />
          )}

          {activeView === 'google_drive' && (
            <GoogleDriveExplorer />
          )}

          {activeView === 'aetherium_core' && (
            <AetheriumCoreAI 
              initialDirective={pendingDirective}
              onAddLog={addLogEvent}
            />
          )}
        </main>

        {/* Global Persistent Footer with System Health Monitor */}
        <footer className="border-t border-[#1e293b] bg-[#090a0f]/95 backdrop-blur-md mt-12 py-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            {/* System Health Monitor - Persistent Mini-Widget */}
            <SystemHealthMonitor
              onTelemetryUpdate={handleTelemetryUpdate}
              onExportCsv={handleExportTelemetryCsv}
            />

            {/* Footer Details: Canary Trap & Node Metadata */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center text-xs text-slate-500 font-mono gap-4 pt-4 border-t border-[#1e293b]">
              <div className="max-w-2xl">
                 <span className="block mb-1 text-slate-400 font-semibold">CANARY TRAP:</span>
                 {CANON_DATA.security_protocols.canary_trap}
              </div>
              <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
                <div>
                  SECURE_HASH: 0x9f...a3b2
                </div>
                <a 
                  href="https://github.com/emergenceofone-glitch/Nexus" 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="flex items-center gap-2 text-slate-400 hover:text-slate-100 transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/></svg>
                  SOURCE_REPO
                </a>
              </div>
            </div>
          </div>
        </footer>
      </div>

      {/* Project Detail Modal */}
      <AnimatePresence>
        {selectedProject && (
          <ProjectModal 
              name={selectedProject.name} 
              data={selectedProject.data} 
              sourceNode={CANON_DATA.meta.source_node}
              relatedActions={PROPOSED_ACTIONS.filter(action => 
                action.title.toLowerCase().includes(selectedProject.name.replace(/_/g, ' ').toLowerCase()) ||
                action.context.toLowerCase().includes(selectedProject.name.replace(/_/g, ' ').toLowerCase())
              )}
              onClose={() => setSelectedProject(null)} 
          />
        )}
      </AnimatePresence>
      
      {/* Global Search Modal Overlay (Cmd+K) */}
      <GlobalSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectView={(v) => setActiveView(v)}
        onSelectProject={(projKey) => {
          const rawProj = CANON_DATA.projects[projKey as keyof typeof CANON_DATA.projects];
          if (rawProj) {
            setSelectedProject({
              name: projKey,
              data: rawProj as ProjectDetails
            });
          }
        }}
      />

      {/* Toggleable System Event Log */}
      <SystemEventLog
        logs={eventLogs}
        onClearLogs={() => setEventLogs([])}
        onExportCsv={handleExportTelemetryCsv}
        autoCycleActive={autoCycleOps}
        currentPhaseName={currentPhase?.name}
      />

      {/* Full-Screen Cybernetic Operations Console HUD Overlay */}
      <CyberneticOperationsConsole
        isOpen={isConsoleHudOpen}
        onClose={() => setIsConsoleHudOpen(false)}
        activeView={activeView}
        onSelectView={(v) => setActiveView(v)}
        autoCycleActive={autoCycleOps}
        onToggleAutoCycle={() => setAutoCycleOps(prev => !prev)}
        cycleCount={cycleCount}
        currentPhase={currentPhase}
        cycleCountdown={cycleCountdown}
        cycleDuration={cycleDuration}
        onNextCycle={handleNextCycle}
        eventLogs={eventLogs}
        onDispatchDirective={handleDispatchDirective}
        onAddLog={addLogEvent}
        onClearLogs={() => setEventLogs([])}
        onExportCsv={handleExportTelemetryCsv}
        onOpenSearch={() => setIsSearchOpen(true)}
        timeLeft={timeLeft}
      />

      {/* Sign-In & Operator Session Modal */}
      <SignInModal
        isOpen={isSignInOpen}
        onClose={() => setIsSignInOpen(false)}
        onAuthEvent={addLogEvent}
      />

      <Analytics />
    </div>
  );
};

export default App;