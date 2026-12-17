import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Orbit,
  Target,
  Activity,
  Play,
  Pause,
  FastForward,
  X,
  Compass,
  Cpu,
  ChevronRight,
  Terminal as TerminalIcon,
  CornerDownLeft,
  FileSpreadsheet
} from 'lucide-react';
import { CANON_DATA } from '../constants';
import { LogEvent } from './SystemEventLog';

interface CyberneticOperationsConsoleProps {
  isOpen: boolean;
  onClose: () => void;
  activeView: string;
  onSelectView: (view: any) => void;
  autoCycleActive: boolean;
  onToggleAutoCycle: () => void;
  cycleCount: number;
  currentPhase: { name: string; label: string };
  cycleCountdown: number;
  cycleDuration: number;
  onNextCycle: () => void;
  eventLogs: LogEvent[];
  onDispatchDirective: (directive: any) => void;
  onAddLog?: (type: LogEvent['type'], message: string, code?: string) => void;
  onClearLogs?: () => void;
  onExportCsv?: () => void;
  onOpenSearch?: () => void;
  timeLeft: { d: number; h: number; m: number; s: number } | null;
}

interface ConsoleLine {
  id: string;
  timestamp: string;
  text: string;
  tone?: 'default' | 'emerald' | 'gold' | 'muted';
}

export const CyberneticOperationsConsole: React.FC<CyberneticOperationsConsoleProps> = ({
  isOpen,
  onClose,
  activeView,
  onSelectView,
  autoCycleActive,
  onToggleAutoCycle,
  cycleCount,
  currentPhase,
  cycleCountdown,
  cycleDuration,
  onNextCycle,
  eventLogs,
  onDispatchDirective,
  onAddLog,
  onClearLogs,
  onExportCsv,
  onOpenSearch,
  timeLeft
}) => {
  const [utcTime, setUtcTime] = useState<string>('');
  const [commandInput, setCommandInput] = useState<string>('');
  const [consoleLines, setConsoleLines] = useState<ConsoleLine[]>([]);
  const streamRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const updateTime = () => {
      setUtcTime(new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  useEffect(() => {
    if (streamRef.current) {
      streamRef.current.scrollTop = streamRef.current.scrollHeight;
    }
  }, [eventLogs, consoleLines, isOpen]);

  const quickDirectives = [
    CANON_DATA.directives.primary_functions[0],
    CANON_DATA.directives.primary_functions[1],
    CANON_DATA.directives.ethical_guidelines[0],
    CANON_DATA.directives.long_term_objectives[0]
  ];

  const viewsList = [
    { id: 'nexus', label: 'NEXUS CONSOLE', aliases: ['nexus', 'home', 'dashboard', 'console'] },
    { id: 'trajectory_sandbox', label: 'TRAJECTORY SANDBOX', aliases: ['trajectory', 'trajectory_sandbox', 'sandbox', 'orbit'] },
    { id: 'observx_repo', label: 'REPOS SNAPSHOT', aliases: ['repo', 'repos', 'observx_repo', 'snapshot'] },
    { id: 'observx_progression', label: 'FEEDBACK & PROGRESS', aliases: ['progress', 'feedback', 'observx_progression'] },
    { id: 'google_drive', label: 'GOOGLE DRIVE', aliases: ['drive', 'google_drive', 'files'] },
    { id: 'aetherium_core', label: 'AETHERIUM AI CORE', aliases: ['core', 'ai', 'aetherium', 'aetherium_core'] }
  ];

  const appendConsoleLine = (text: string, tone: ConsoleLine['tone'] = 'default') => {
    const stamp = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    setConsoleLines(prev => [
      ...prev.slice(-30),
      {
        id: `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: stamp,
        text,
        tone
      }
    ]);
  };

  const handleCommandSubmit = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    const raw = commandInput.trim();
    if (!raw) return;

    const lower = raw.toLowerCase();
    const parts = lower.split(/\s+/);
    const cmd = parts[0];
    const arg = parts.slice(1).join(' ');

    appendConsoleLine(`> ${raw}`, 'emerald');
    setCommandInput('');

    if (cmd === 'help' || cmd === '?') {
      appendConsoleLine(
        'HUD_CMD // help | aco | next | csv | view <nexus|trajectory|repo|progress|drive|core> | dispatch <1-4> | search | clear | exit',
        'gold'
      );
      return;
    }

    if (cmd === 'csv' || cmd === 'export') {
      onExportCsv?.();
      appendConsoleLine('EXPORT::CSV -> Downloaded SystemEventLog & Telemetry CSV', 'emerald');
      return;
    }

    if (cmd === 'exit' || cmd === 'close' || cmd === 'quit') {
      onAddLog?.('system', 'HUD Console minimized via command interface', 'HUD_EXIT');
      onClose();
      return;
    }

    if (cmd === 'clear' || cmd === 'cls') {
      setConsoleLines([]);
      onClearLogs?.();
      return;
    }

    if (cmd === 'aco') {
      if ((arg === 'start' || arg === 'on' || arg === 'resume') && !autoCycleActive) {
        onToggleAutoCycle();
        appendConsoleLine('ACO::STATE -> ACTIVE', 'emerald');
      } else if ((arg === 'pause' || arg === 'off' || arg === 'stop') && autoCycleActive) {
        onToggleAutoCycle();
        appendConsoleLine('ACO::STATE -> PAUSED', 'gold');
      } else if (!arg || arg === 'toggle') {
        onToggleAutoCycle();
        appendConsoleLine(`ACO::STATE -> ${autoCycleActive ? 'PAUSED' : 'ACTIVE'}`, 'emerald');
      } else {
        appendConsoleLine(`ACO::STATE -> ${autoCycleActive ? 'ACTIVE' : 'PAUSED'} (already in requested state)`, 'muted');
      }
      return;
    }

    if (cmd === 'next' || cmd === 'cycle' || cmd === 'step') {
      onNextCycle();
      appendConsoleLine(`CYCLE::SHIFT -> Cycle #${cycleCount + 1} queued`, 'emerald');
      return;
    }

    if (cmd === 'search' || cmd === 'find') {
      onClose();
      onOpenSearch?.();
      return;
    }

    if (cmd === 'view' || cmd === 'goto' || cmd === 'open') {
      const matched = viewsList.find(
        v => v.id === arg || v.aliases.includes(arg)
      );
      if (matched) {
        onAddLog?.('view', `Console command routed interface to ${matched.label}`, 'CMD_VIEW');
        onSelectView(matched.id);
        onClose();
      } else {
        appendConsoleLine(
          `ERR::UNKNOWN_VIEW "${arg || ''}" — valid: nexus, trajectory, repo, progress, drive, core`,
          'gold'
        );
      }
      return;
    }

    if (cmd === 'dispatch') {
      const idx = parseInt(arg, 10) - 1;
      const targetDirective =
        !Number.isNaN(idx) && quickDirectives[idx]
          ? quickDirectives[idx]
          : quickDirectives[0];
      appendConsoleLine(`DIRECTIVE::DISPATCH -> ${targetDirective.title}`, 'emerald');
      onDispatchDirective(targetDirective);
      onClose();
      return;
    }

    onAddLog?.('action', `Executed HUD command: ${raw}`, 'HUD_CMD');
    appendConsoleLine(`EXEC::ACK // "${raw}" committed to telemetry log`, 'default');
  };

  const baselineDate = utcTime || '2026-05-14T11:43:01Z';
  const baselineEntries: ConsoleLine[] = [
    {
      id: 'base-1',
      timestamp: baselineDate,
      text: `NODE::${CANON_DATA.meta.source_node} -> Active (Matrix 1+1=1)`,
      tone: 'default'
    },
    {
      id: 'base-2',
      timestamp: baselineDate,
      text: `SYNC_VECTOR::${currentPhase.name} -> ${autoCycleActive ? 'Streaming' : 'Verified'}`,
      tone: 'default'
    },
    {
      id: 'base-3',
      timestamp: baselineDate,
      text: 'AXIOM_0.1::FLUCTUATION -> Organize potential non-equality',
      tone: 'default'
    }
  ];

  const mergedLogs: ConsoleLine[] = [
    ...baselineEntries,
    ...eventLogs.slice(-8).map(log => ({
      id: log.id,
      timestamp: log.timestamp,
      text: `${log.code ? `${log.code} :: ` : ''}${log.message}`,
      tone: (log.type === 'phase' ? 'emerald' : log.type === 'action' ? 'gold' : 'default') as ConsoleLine['tone']
    })),
    ...consoleLines
  ];

  const cycleProgress = Math.min(
    100,
    Math.max(0, Math.round(((cycleDuration - cycleCountdown) / cycleDuration) * 100))
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="hud-backdrop flex items-center justify-center p-3 sm:p-6 overflow-y-auto font-mono"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="nexus-console-modal w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            {/* Modal Header */}
            <header className="modal-header px-5 py-3.5 border-b border-[#1e293b] bg-[#090d11]/90 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#10b981] shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs sm:text-sm font-bold tracking-[0.16em] text-slate-100 uppercase">
                    NEXUS CONSOLE // HUD
                  </span>
                  <span className="hidden md:inline-block ml-3 text-[10px] tracking-widest text-[#34d399] uppercase">
                    IMMUTABLE MATRIX 1+1=1
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 text-[11px]">
                <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#0d131a] border border-[#1e293b]">
                  <span className="text-[9px] text-slate-500 uppercase tracking-wider">TARGET</span>
                  <span className="text-[#34d399] font-bold tabular-nums">
                    {timeLeft ? `${timeLeft.d}d ${timeLeft.h}h ${timeLeft.m}m ${timeLeft.s}s` : 'LOCKED'}
                  </span>
                </div>

                <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#0d131a] border border-[#1e293b]">
                  <span className="text-[9px] text-slate-500 uppercase tracking-wider">UTC</span>
                  <span className="text-slate-300 font-semibold tabular-nums">
                    {utcTime || 'SYNCHRONIZING'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="btn-close inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0d131a] border border-[#1e293b] hover:border-[#10b981]/60 text-slate-400 hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Close HUD Console [Esc or F]"
                  aria-label="Close HUD Console"
                >
                  <X className="w-4 h-4" />
                  <span className="text-[10px] uppercase tracking-wider hidden sm:inline">[F]</span>
                </button>
              </div>
            </header>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-5">
              {/* Live Telemetry Stream & Interactive Command Input (Style Reference Core) */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-widest text-slate-400">
                  <span className="flex items-center gap-2 text-[#34d399] font-semibold">
                    <TerminalIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    LIVE TELEMETRY STREAM
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums text-slate-500">
                      {mergedLogs.length} EVENTS · CYCLE #{String(cycleCount).padStart(3, '0')}
                    </span>
                    {onExportCsv && (
                      <button
                        type="button"
                        onClick={onExportCsv}
                        aria-label="Export event logs and telemetry data as CSV"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#10b981]/12 hover:bg-[#10b981]/22 border border-[#10b981]/40 text-[#34d399] text-[10px] font-bold tracking-wider transition-colors cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3 h-3" aria-hidden="true" />
                        <span>EXPORT CSV</span>
                      </button>
                    )}
                  </div>
                </div>

                <div
                  ref={streamRef}
                  className="telemetry-stream p-3.5 max-h-44 min-h-[124px] overflow-y-auto custom-scrollbar space-y-1.5 text-xs leading-relaxed"
                >
                  {mergedLogs.map((entry) => (
                    <p
                      key={entry.id}
                      className={`break-words ${
                        entry.tone === 'emerald'
                          ? '!text-[#34d399]'
                          : entry.tone === 'gold'
                          ? '!text-[#d99b38]'
                          : ''
                      }`}
                    >
                      <span className="text-slate-500">[{entry.timestamp}]</span>{' '}
                      <span>// {entry.text}</span>
                    </p>
                  ))}
                </div>

                <form onSubmit={handleCommandSubmit} className="input-wrapper relative flex items-center gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    placeholder="> Execute command... (help, aco, next, view <target>, search, exit)"
                    className="console-input w-full px-4 py-2.5 pr-24 text-xs sm:text-sm font-mono placeholder:text-slate-500 transition-colors"
                    aria-label="Execute Nexus Console command"
                  />
                  <button
                    type="submit"
                    className="absolute right-1.5 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#10b981]/15 hover:bg-[#10b981]/25 border border-[#10b981]/50 text-[#34d399] text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>EXEC</span>
                    <CornerDownLeft className="w-3 h-3" />
                  </button>
                </form>
              </section>

              {/* Main 3-Module Operational Deck */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Module 1: Autonomous Cycle Operations */}
                <div className="lg:col-span-4 bg-[#090d11] border border-[#1e293b] rounded-xl p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Activity className="w-4 h-4 text-[#10b981] shrink-0" />
                        <h3 className="text-[11px] font-bold text-slate-200 uppercase tracking-wider truncate">
                          Autonomous Cycle Ops
                        </h3>
                      </div>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded border font-bold shrink-0 ${
                          autoCycleActive
                            ? 'bg-[#10b981]/12 text-[#34d399] border-[#10b981]/50'
                            : 'bg-[#0d131a] text-slate-400 border-[#1e293b]'
                        }`}
                      >
                        {autoCycleActive ? 'ACTIVE' : 'PAUSED'}
                      </span>
                    </div>

                    <div className="bg-[#0d131a] p-3.5 rounded-lg border border-[#1e293b]">
                      <span className="text-[9px] text-slate-500 uppercase tracking-wider block mb-1">
                        Current Execution Phase
                      </span>
                      <div className="text-xs font-bold text-[#34d399] truncate">{currentPhase.name}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5 truncate">{currentPhase.label}</div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="bg-[#0d131a] p-3 rounded-lg border border-[#1e293b]">
                        <span className="text-[9px] text-slate-500 uppercase block">Cycle Count</span>
                        <span className="text-sm font-bold text-slate-100 tabular-nums">
                          #{String(cycleCount).padStart(3, '0')}
                        </span>
                      </div>
                      <div className="bg-[#0d131a] p-3 rounded-lg border border-[#1e293b]">
                        <span className="text-[9px] text-slate-500 uppercase block">Next Shift</span>
                        <span className="text-sm font-bold text-[#34d399] tabular-nums">
                          {cycleCountdown}s
                        </span>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-[10px] text-slate-500 mb-1.5">
                        <span>CYCLE PROGRESSION</span>
                        <span className="tabular-nums text-slate-300">{cycleProgress}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-[#0d131a] border border-[#1e293b] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#10b981] transition-all duration-700 ease-linear"
                          style={{ width: `${cycleProgress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#1e293b] flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onToggleAutoCycle}
                      className={`flex-1 py-2 px-3 rounded-lg text-[11px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                        autoCycleActive
                          ? 'bg-[#d99b38]/12 hover:bg-[#d99b38]/20 text-[#d99b38] border border-[#d99b38]/40'
                          : 'bg-[#10b981] hover:bg-[#34d399] text-[#090a0f]'
                      }`}
                    >
                      {autoCycleActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{autoCycleActive ? 'PAUSE ACO [Space]' : 'RESUME ACO [Space]'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onNextCycle}
                      className="p-2 rounded-lg bg-[#0d131a] hover:bg-[#1e293b] border border-[#1e293b] text-slate-200 transition-colors cursor-pointer shrink-0"
                      title="Fast forward to next phase"
                      aria-label="Fast forward to next phase"
                    >
                      <FastForward className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Module 2: Orbital Vector & Regolith Metrics */}
                <div className="lg:col-span-4 bg-[#090d11] border border-[#1e293b] rounded-xl p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Orbit className="w-4 h-4 text-[#10b981] shrink-0" />
                        <h3 className="text-[11px] font-bold text-slate-200 uppercase tracking-wider truncate">
                          Orbital Vector &amp; Regolith
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectView('trajectory_sandbox');
                          onClose();
                        }}
                        className="text-[10px] text-[#34d399] hover:text-emerald-200 flex items-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>EXPAND</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <div className="bg-[#0d131a] p-3 rounded-lg border border-[#1e293b] flex items-center justify-between gap-3">
                        <div>
                          <span className="text-[9px] text-slate-500 block uppercase">Harmonic Lock</span>
                          <span className="text-sm font-bold text-[#34d399] tabular-nums">426.88 Hz</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[9px] text-slate-500 block uppercase">Phase Variance</span>
                          <span className="text-xs font-bold text-slate-200 tabular-nums">0.0012%</span>
                        </div>
                      </div>

                      <div className="bg-[#0d131a] p-3 rounded-lg border border-[#1e293b] flex items-center justify-between gap-3">
                        <div>
                          <span className="text-[9px] text-slate-500 block uppercase">Substrate Depth</span>
                          <span className="text-sm font-bold text-slate-100 tabular-nums">4.20 m (Nominal)</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[9px] text-slate-500 block uppercase">Silica Matrix</span>
                          <span className="text-xs font-bold text-[#d99b38] tabular-nums">1.618 kg</span>
                        </div>
                      </div>

                      <div className="bg-[#0d131a] p-3 rounded-lg border border-[#1e293b] flex items-center justify-between gap-3">
                        <div>
                          <span className="text-[9px] text-slate-500 block uppercase">Descent Corridor</span>
                          <span className="text-sm font-bold text-slate-100">Utopia Planitia</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[9px] text-slate-500 block uppercase">Coordinates</span>
                          <span className="text-xs font-bold text-slate-400 tabular-nums">
                            {CANON_DATA.mission_vector.coordinates}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#1e293b]">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectView('trajectory_sandbox');
                        onClose();
                      }}
                      className="w-full py-2 px-3 rounded-lg bg-[#0d131a] hover:bg-[#1e293b] border border-[#1e293b] text-slate-200 text-[11px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Compass className="w-3.5 h-3.5 text-[#10b981]" />
                      <span>OPEN TRAJECTORY SANDBOX</span>
                    </button>
                  </div>
                </div>

                {/* Module 3: Quick Autonomous Dispatch */}
                <div className="lg:col-span-4 bg-[#090d11] border border-[#1e293b] rounded-xl p-4 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Target className="w-4 h-4 text-[#10b981] shrink-0" />
                        <h3 className="text-[11px] font-bold text-slate-200 uppercase tracking-wider truncate">
                          Quick Autonomous Dispatch
                        </h3>
                      </div>
                      <span className="text-[9px] text-slate-500 uppercase tracking-wider shrink-0">
                        CANON VECTORS
                      </span>
                    </div>

                    <div className="space-y-2">
                      {quickDirectives.map((d, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-lg bg-[#0d131a] border border-[#1e293b] hover:border-[#10b981]/50 transition-colors flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-[9px] text-[#34d399] font-bold uppercase truncate">
                              {idx + 1}. {d.category}
                            </div>
                            <div className="text-xs text-slate-100 font-semibold truncate">{d.title}</div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              onDispatchDirective(d);
                              onClose();
                            }}
                            className="px-2.5 py-1 rounded bg-[#10b981]/12 hover:bg-[#10b981]/25 text-[#34d399] text-[10px] font-bold border border-[#10b981]/40 flex items-center gap-1 shrink-0 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Play className="w-2.5 h-2.5" />
                            <span>DISPATCH</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#1e293b]">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectView('aetherium_core');
                        onClose();
                      }}
                      className="w-full py-2 px-3 rounded-lg bg-[#10b981]/12 hover:bg-[#10b981]/22 text-[#34d399] border border-[#10b981]/50 text-[11px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Cpu className="w-3.5 h-3.5" />
                      <span>OPEN AETHERIUM AI CORE</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Navigation Dock */}
            <footer className="px-5 py-3 border-t border-[#1e293b] bg-[#090d11]/90 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {viewsList.map((view) => (
                  <button
                    key={view.id}
                    type="button"
                    onClick={() => {
                      onSelectView(view.id);
                      onClose();
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-bold tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      activeView === view.id
                        ? 'axiom-item-active'
                        : 'text-slate-400 hover:text-slate-100 border border-transparent hover:bg-[#0d131a]'
                    }`}
                  >
                    {view.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-500">
                <span className="uppercase tracking-wider">SHORTCUTS:</span>
                <span className="text-slate-300">[F] HUD</span>
                <span className="text-slate-300">[Space] ACO</span>
                <span className="text-slate-300">[⌘K] Search</span>
                <span className="text-slate-300">[Esc] Close</span>
              </div>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default CyberneticOperationsConsole;
