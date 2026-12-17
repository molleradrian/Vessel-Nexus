import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Activity, 
  Cpu, 
  HardDrive, 
  Wifi, 
  ChevronUp, 
  ChevronDown, 
  RefreshCw, 
  CheckCircle2, 
  AlertTriangle, 
  X,
  Server,
  Zap,
  Gauge,
  FileSpreadsheet
} from 'lucide-react';

export interface HealthData {
  memory: {
    usedMB: number;
    totalMB: number;
    limitMB: number;
    percent: number;
    status: 'nominal' | 'elevated' | 'critical';
    history: number[];
  };
  cpu: {
    loadPercent: number;
    fps: number;
    status: 'nominal' | 'elevated' | 'high';
    history: number[];
  };
  latency: {
    currentMs: number;
    minMs: number;
    avgMs: number;
    maxMs: number;
    status: 'optimal' | 'normal' | 'elevated' | 'degraded';
    history: number[];
    lastPingTime: string;
  };
  server: {
    online: boolean;
    uptimeSeconds: number;
    nodeName: string;
  };
}

// Mini SVG Sparkline Component
const Sparkline: React.FC<{
  data: number[];
  color: string;
  height?: number;
  width?: number;
  maxVal?: number;
}> = ({ data, color, height = 24, width = 64, maxVal = 100 }) => {
  if (data.length < 2) return null;
  const max = maxVal || Math.max(...data, 1);
  const points = data
    .map((val, idx) => {
      const x = (idx / (data.length - 1)) * width;
      const y = height - (Math.min(val, max) / max) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={width} height={height} className="overflow-visible shrink-0">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
};

export const CPU_WARNING_THRESHOLD = 85;
export const MEMORY_WARNING_THRESHOLD = 90;

export const SystemHealthMonitor: React.FC<{
  className?: string;
  showInFooter?: boolean;
  onTelemetryUpdate?: (snapshot: HealthData) => void;
  onExportCsv?: () => void;
}> = ({ className = '', showInFooter = true, onTelemetryUpdate, onExportCsv }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [refreshInterval, setRefreshInterval] = useState<number>(2000);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [dismissedAlerts, setDismissedAlerts] = useState<{ cpu: boolean; memory: boolean }>({
    cpu: false,
    memory: false,
  });
  const [diagnosticAlertOverride, setDiagnosticAlertOverride] = useState<'none' | 'cpu' | 'memory' | 'both'>('none');

  // Core Telemetry State
  const [telemetry, setTelemetry] = useState<HealthData>({
    memory: {
      usedMB: 48.2,
      totalMB: 128.0,
      limitMB: 2048,
      percent: 24,
      status: 'nominal',
      history: [20, 22, 21, 23, 24, 25, 24, 23, 24],
    },
    cpu: {
      loadPercent: 12,
      fps: 60,
      status: 'nominal',
      history: [10, 14, 12, 18, 15, 12, 11, 13, 12],
    },
    latency: {
      currentMs: 24,
      minMs: 16,
      avgMs: 26,
      maxMs: 48,
      status: 'optimal',
      history: [28, 24, 30, 22, 26, 25, 24],
      lastPingTime: 'Just now',
    },
    server: {
      online: true,
      uptimeSeconds: 360,
      nodeName: 'VESSEL_NEXUS_CORE',
    },
  });

  // Main Thread CPU & Frame Rate Tracker
  const frameCountRef = useRef(0);
  const lastTimeRef = useRef(performance.now());
  const rafIdRef = useRef<number | null>(null);
  const lagSamplesRef = useRef<number[]>([]);

  // Frame timing loop to calculate actual UI event loop pressure & FPS
  useEffect(() => {
    let active = true;

    const measureFrame = (now: number) => {
      if (!active) return;
      frameCountRef.current += 1;
      const delta = now - lastTimeRef.current;

      // Every ~1 second compute FPS and thread lag ratio
      if (delta >= 1000) {
        const computedFps = Math.min(60, Math.round((frameCountRef.current * 1000) / delta));
        frameCountRef.current = 0;
        lastTimeRef.current = now;

        // Ideal frame is 16.67ms. If frames took longer, compute thread pressure
        const avgLag = lagSamplesRef.current.length > 0 
          ? lagSamplesRef.current.reduce((a, b) => a + b, 0) / lagSamplesRef.current.length 
          : 0;
        lagSamplesRef.current = [];

        // Estimate CPU load: inversely proportional to FPS drop + thread delay
        const fpsDeficit = Math.max(0, 60 - computedFps);
        const approxLoad = Math.min(
          98,
          Math.max(4, Math.round(fpsDeficit * 2.8 + avgLag * 1.5 + (Math.random() * 5 + 6)))
        );

        setTelemetry(prev => {
          const newHist = [...prev.cpu.history.slice(-14), approxLoad];
          const status = approxLoad > CPU_WARNING_THRESHOLD ? 'high' : approxLoad > 50 ? 'elevated' : 'nominal';
          return {
            ...prev,
            cpu: {
              loadPercent: approxLoad,
              fps: computedFps,
              status,
              history: newHist,
            },
          };
        });
      }

      // Check single frame jitter
      const expectedTime = 16.67;
      if (delta > expectedTime) {
        lagSamplesRef.current.push(Math.min(50, delta - expectedTime));
      }

      rafIdRef.current = requestAnimationFrame(measureFrame);
    };

    rafIdRef.current = requestAnimationFrame(measureFrame);
    return () => {
      active = false;
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, []);

  // Ping & Server Health Query
  const pingServer = useCallback(async () => {
    setIsRefreshing(true);
    const start = performance.now();
    try {
      const res = await fetch(`/api/health?t=${Date.now()}`, {
        cache: 'no-store',
      });
      const end = performance.now();
      const rtt = Math.max(4, Math.round(end - start));
      const data = await res.json().catch(() => ({}));

      const nowTime = new Date().toTimeString().split(' ')[0];

      // Read browser memory if available in Chromium
      let memUsedMB = 48;
      let memTotalMB = 128;
      let memLimitMB = 2048;
      let memPercent = 24;

      const navMemory = (performance as any)?.memory;
      if (navMemory) {
        memUsedMB = Math.round((navMemory.usedJSHeapSize / (1024 * 1024)) * 10) / 10;
        memTotalMB = Math.round((navMemory.totalJSHeapSize / (1024 * 1024)) * 10) / 10;
        memLimitMB = Math.round((navMemory.jsHeapSizeLimit / (1024 * 1024)) * 10) / 10;
        memPercent = Math.min(100, Math.round((memUsedMB / memLimitMB) * 100));
      } else if (data?.memory?.heapUsedMB) {
        memUsedMB = data.memory.heapUsedMB;
        memTotalMB = data.memory.heapTotalMB;
        memPercent = Math.min(100, Math.round((memUsedMB / memTotalMB) * 100));
      }

      setTelemetry(prev => {
        const newLatHist = [...prev.latency.history.slice(-14), rtt];
        const minMs = Math.min(...newLatHist);
        const maxMs = Math.max(...newLatHist);
        const avgMs = Math.round(newLatHist.reduce((a, b) => a + b, 0) / newLatHist.length);

        const latStatus = rtt < 60 ? 'optimal' : rtt < 150 ? 'normal' : rtt < 300 ? 'elevated' : 'degraded';
        const memStatus = memPercent > MEMORY_WARNING_THRESHOLD ? 'critical' : memPercent > 70 ? 'elevated' : 'nominal';

        return {
          ...prev,
          memory: {
            usedMB: memUsedMB,
            totalMB: memTotalMB,
            limitMB: memLimitMB,
            percent: memPercent,
            status: memStatus,
            history: [...prev.memory.history.slice(-14), memPercent],
          },
          latency: {
            currentMs: rtt,
            minMs,
            avgMs,
            maxMs,
            status: latStatus,
            history: newLatHist,
            lastPingTime: nowTime,
          },
          server: {
            online: true,
            uptimeSeconds: data?.uptimeSeconds || prev.server.uptimeSeconds + 2,
            nodeName: data?.node || prev.server.nodeName,
          },
        };
      });
    } catch {
      // Offline fallback handling
      setTelemetry(prev => ({
        ...prev,
        latency: {
          ...prev.latency,
          currentMs: 999,
          status: 'degraded',
          lastPingTime: 'Connection Timeout',
        },
        server: {
          ...prev.server,
          online: false,
        },
      }));
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  // Compute effective telemetry (applying diagnostic override only when explicitly toggled)
  const effectiveCpuLoad =
    diagnosticAlertOverride === 'cpu' || diagnosticAlertOverride === 'both'
      ? Math.max(91, telemetry.cpu.loadPercent)
      : telemetry.cpu.loadPercent;
  const effectiveCpuStatus: HealthData['cpu']['status'] =
    effectiveCpuLoad > CPU_WARNING_THRESHOLD ? 'high' : effectiveCpuLoad > 50 ? 'elevated' : 'nominal';

  const effectiveMemPercent =
    diagnosticAlertOverride === 'memory' || diagnosticAlertOverride === 'both'
      ? Math.max(94, telemetry.memory.percent)
      : telemetry.memory.percent;
  const effectiveMemUsedMB =
    diagnosticAlertOverride === 'memory' || diagnosticAlertOverride === 'both'
      ? Math.round((telemetry.memory.limitMB * (effectiveMemPercent / 100)) * 10) / 10
      : telemetry.memory.usedMB;
  const effectiveMemStatus: HealthData['memory']['status'] =
    effectiveMemPercent > MEMORY_WARNING_THRESHOLD ? 'critical' : effectiveMemPercent > 70 ? 'elevated' : 'nominal';

  const isCpuWarning = effectiveCpuLoad > CPU_WARNING_THRESHOLD;
  const isMemoryWarning = effectiveMemPercent > MEMORY_WARNING_THRESHOLD;
  const hasAnyWarning = isCpuWarning || isMemoryWarning;

  // Reset dismissed alert state automatically once metric recovers below threshold
  useEffect(() => {
    if (!isCpuWarning && dismissedAlerts.cpu) {
      setDismissedAlerts(prev => ({ ...prev, cpu: false }));
    }
    if (!isMemoryWarning && dismissedAlerts.memory) {
      setDismissedAlerts(prev => ({ ...prev, memory: false }));
    }
  }, [isCpuWarning, isMemoryWarning, dismissedAlerts.cpu, dismissedAlerts.memory]);

  const showCpuBanner = isCpuWarning && !dismissedAlerts.cpu;
  const showMemoryBanner = isMemoryWarning && !dismissedAlerts.memory;
  const hasHiddenWarning = (isCpuWarning && dismissedAlerts.cpu) || (isMemoryWarning && dismissedAlerts.memory);
  const activeWarningCount = (isCpuWarning ? 1 : 0) + (isMemoryWarning ? 1 : 0);

  // Notify parent whenever effective telemetry updates
  useEffect(() => {
    onTelemetryUpdate?.({
      ...telemetry,
      cpu: {
        ...telemetry.cpu,
        loadPercent: effectiveCpuLoad,
        status: effectiveCpuStatus,
      },
      memory: {
        ...telemetry.memory,
        usedMB: effectiveMemUsedMB,
        percent: effectiveMemPercent,
        status: effectiveMemStatus,
      },
    });
  }, [
    telemetry,
    effectiveCpuLoad,
    effectiveCpuStatus,
    effectiveMemUsedMB,
    effectiveMemPercent,
    effectiveMemStatus,
    onTelemetryUpdate,
  ]);

  // Interval trigger for periodic health heartbeat
  useEffect(() => {
    if (refreshInterval === 0) return;
    pingServer();
    const interval = setInterval(pingServer, refreshInterval);
    return () => clearInterval(interval);
  }, [pingServer, refreshInterval]);

  // Color helpers
  const getStatusColor = (status: 'nominal' | 'elevated' | 'critical' | 'optimal' | 'normal' | 'degraded' | 'high') => {
    switch (status) {
      case 'nominal':
      case 'optimal':
        return 'text-emerald-400';
      case 'normal':
        return 'text-cyan-400';
      case 'elevated':
        return 'text-amber-400';
      case 'critical':
      case 'high':
      case 'degraded':
        return 'text-rose-400';
      default:
        return 'text-zinc-400';
    }
  };

  const getStatusBg = (status: 'nominal' | 'elevated' | 'critical' | 'optimal' | 'normal' | 'degraded' | 'high') => {
    switch (status) {
      case 'nominal':
      case 'optimal':
        return 'bg-emerald-500';
      case 'normal':
        return 'bg-cyan-500';
      case 'elevated':
        return 'bg-amber-500';
      case 'critical':
      case 'high':
      case 'degraded':
        return 'bg-rose-500';
      default:
        return 'bg-zinc-500';
    }
  };

  const formatUptime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const hrs = Math.floor(mins / 60);
    if (hrs > 0) return `${hrs}h ${mins % 60}m`;
    return `${mins}m ${seconds % 60}s`;
  };

  const cycleDiagnosticTest = () => {
    setDismissedAlerts({ cpu: false, memory: false });
    setDiagnosticAlertOverride(prev => {
      if (prev === 'none') return 'cpu';
      if (prev === 'cpu') return 'memory';
      if (prev === 'memory') return 'both';
      return 'none';
    });
  };

  return (
    <div className={`relative font-mono text-xs ${className}`}>
      {/* Visual Warning Banners (Triggered when CPU > 85% or Memory > 90%) */}
      <AnimatePresence>
        {(showCpuBanner || showMemoryBanner) && (
          <motion.div
            initial={{ opacity: 0, y: 8, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: 8, height: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="mb-2.5 space-y-2 overflow-hidden"
            role="alert"
            aria-live="assertive"
          >
            {showCpuBanner && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-rose-950/90 border border-rose-500/60 shadow-[0_0_20px_rgba(244,63,94,0.2)] text-rose-100 backdrop-blur-md">
                <div className="flex items-start sm:items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 shrink-0 mt-0.5 sm:mt-0">
                    <AlertTriangle className="w-4 h-4 animate-pulse" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-rose-200 tracking-tight">
                        CPU Load Warning: {effectiveCpuLoad}%
                      </span>
                      <span className="text-[10px] text-rose-300/90">
                        Exceeds {CPU_WARNING_THRESHOLD}% threshold · {telemetry.cpu.fps} FPS
                      </span>
                      {diagnosticAlertOverride === 'cpu' || diagnosticAlertOverride === 'both' ? (
                        <span className="text-[10px] text-amber-300 font-semibold">
                          (Test Simulation)
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-rose-200/80 mt-0.5">
                      Main-thread compute contention detected. Frame scheduling may degrade.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 shrink-0">
                  {!isExpanded && (
                    <button
                      type="button"
                      onClick={() => setIsExpanded(true)}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-100 text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      Inspect
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDismissedAlerts(prev => ({ ...prev, cpu: true }))}
                    aria-label="Dismiss CPU load warning"
                    className="p-1 rounded-lg hover:bg-rose-500/20 text-rose-300 hover:text-white transition-colors cursor-pointer"
                    title="Dismiss warning"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {showMemoryBanner && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-950/90 border border-rose-500/70 shadow-[0_0_20px_rgba(245,158,11,0.2)] text-amber-50 backdrop-blur-md">
                <div className="flex items-start sm:items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 shrink-0 mt-0.5 sm:mt-0">
                    <AlertTriangle className="w-4 h-4 animate-pulse" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-rose-200 tracking-tight">
                        Memory Spike Warning: {effectiveMemPercent}%
                      </span>
                      <span className="text-[10px] text-amber-200/90">
                        Exceeds {MEMORY_WARNING_THRESHOLD}% threshold · {effectiveMemUsedMB} / {telemetry.memory.limitMB} MB
                      </span>
                      {diagnosticAlertOverride === 'memory' || diagnosticAlertOverride === 'both' ? (
                        <span className="text-[10px] text-amber-300 font-semibold">
                          (Test Simulation)
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-amber-100/80 mt-0.5">
                      Heap utilization approaching limit. Consider closing unused views or exporting logs.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 shrink-0">
                  {!isExpanded && (
                    <button
                      type="button"
                      onClick={() => setIsExpanded(true)}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-100 text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      Inspect
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDismissedAlerts(prev => ({ ...prev, memory: true }))}
                    aria-label="Dismiss memory spike warning"
                    className="p-1 rounded-lg hover:bg-rose-500/20 text-rose-200 hover:text-white transition-colors cursor-pointer"
                    title="Dismiss warning"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mini-Widget Persistent Bar */}
      <div 
        className={`w-full bg-zinc-950/90 border rounded-xl px-3.5 py-2.5 transition-all shadow-md backdrop-blur-md ${
          hasAnyWarning
            ? 'border-rose-500/60 shadow-[0_0_20px_rgba(244,63,94,0.16)]'
            : 'border-zinc-800/90 hover:border-zinc-700/90'
        }`}
        role="region"
        aria-label="System Health Monitor"
      >
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Left: Identifier & Health Summary */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative flex items-center justify-center">
              <span
                className={`w-2 h-2 rounded-full ${
                  hasAnyWarning ? 'bg-rose-500' : getStatusBg(telemetry.latency.status)
                } ${telemetry.server.online ? 'animate-pulse' : ''}`}
              />
              <span
                className={`absolute -inset-0.5 rounded-full ${
                  hasAnyWarning ? 'bg-rose-500' : getStatusBg(telemetry.latency.status)
                } opacity-30 blur-[2px]`}
              />
            </div>
            
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-zinc-200 tracking-tight text-[11px] sm:text-xs">
                SYSTEM HEALTH
              </span>
              <span className="text-zinc-600">/</span>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  hasAnyWarning
                    ? 'text-rose-400'
                    : getStatusColor(telemetry.latency.status)
                }`}
              >
                {!telemetry.server.online
                  ? 'OFFLINE'
                  : hasAnyWarning
                  ? 'THRESHOLD ALERT'
                  : telemetry.latency.status}
              </span>
            </div>
          </div>

          {/* Center: Live 3-Pillar Telemetry Metrics */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-[11px] text-zinc-400">
            {/* 1. RAM / Memory */}
            <div
              className={`flex items-center gap-2 border px-2.5 py-1 rounded-lg transition-colors ${
                isMemoryWarning
                  ? 'bg-rose-950/40 border-rose-500/60 text-rose-200'
                  : 'bg-zinc-900/80 border-zinc-850'
              }`}
            >
              {isMemoryWarning ? (
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 animate-pulse" aria-hidden="true" />
              ) : (
                <HardDrive className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              )}
              <div className="flex items-center gap-1.5">
                <span className={isMemoryWarning ? 'text-rose-300 font-semibold' : 'text-zinc-500 font-medium'}>
                  RAM
                </span>
                <span className="text-zinc-200 font-semibold">{effectiveMemUsedMB} MB</span>
                <span className="text-zinc-600">·</span>
                <span className={getStatusColor(effectiveMemStatus)}>
                  {effectiveMemPercent}%
                </span>
              </div>
              {/* Micro visual meter */}
              <div className="w-8 h-1 bg-zinc-800 rounded-full overflow-hidden hidden md:block">
                <div 
                  className={`h-full ${getStatusBg(effectiveMemStatus)} transition-all duration-500`}
                  style={{ width: `${Math.min(100, effectiveMemPercent)}%` }}
                />
              </div>
            </div>

            {/* 2. CPU Load */}
            <div
              className={`flex items-center gap-2 border px-2.5 py-1 rounded-lg transition-colors ${
                isCpuWarning
                  ? 'bg-rose-950/40 border-rose-500/60 text-rose-200'
                  : 'bg-zinc-900/80 border-zinc-850'
              }`}
            >
              {isCpuWarning ? (
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 animate-pulse" aria-hidden="true" />
              ) : (
                <Cpu className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              )}
              <div className="flex items-center gap-1.5">
                <span className={isCpuWarning ? 'text-rose-300 font-semibold' : 'text-zinc-500 font-medium'}>
                  CPU
                </span>
                <span className={`font-semibold ${getStatusColor(effectiveCpuStatus)}`}>
                  {effectiveCpuLoad}%
                </span>
                <span className="text-zinc-600">·</span>
                <span className="text-zinc-400">{telemetry.cpu.fps} FPS</span>
              </div>
              {/* Micro visual meter */}
              <div className="w-8 h-1 bg-zinc-800 rounded-full overflow-hidden hidden md:block">
                <div 
                  className={`h-full ${getStatusBg(effectiveCpuStatus)} transition-all duration-500`}
                  style={{ width: `${Math.min(100, effectiveCpuLoad)}%` }}
                />
              </div>
            </div>

            {/* 3. Network Latency */}
            <div className="flex items-center gap-2 bg-zinc-900/80 border border-zinc-850 px-2.5 py-1 rounded-lg">
              <Wifi className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              <div className="flex items-center gap-1.5">
                <span className="text-zinc-500 font-medium">RTT</span>
                <span className={`font-semibold ${getStatusColor(telemetry.latency.status)}`}>
                  {telemetry.latency.currentMs} ms
                </span>
                <span className="text-zinc-600">·</span>
                <span className="text-zinc-400 text-[10px] hidden sm:inline">
                  {telemetry.latency.status}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Quick Actions & Expand Details */}
          <div className="flex items-center justify-end gap-1.5 shrink-0">
            {hasHiddenWarning && (
              <button
                type="button"
                onClick={() => setDismissedAlerts({ cpu: false, memory: false })}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/50 text-rose-300 transition-colors cursor-pointer text-[10px] font-semibold"
                title="Show dismissed threshold warning banner"
              >
                <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                <span>{activeWarningCount} Alert{activeWarningCount > 1 ? 's' : ''}</span>
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                pingServer();
              }}
              disabled={isRefreshing}
              aria-label="Ping node and measure latency"
              className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-emerald-300 transition-colors cursor-pointer"
              title="Ping node & measure latency"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-emerald-400' : ''}`} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              aria-expanded={isExpanded}
              aria-label={isExpanded ? 'Hide detailed system telemetry' : 'Expand detailed system telemetry'}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white transition-colors cursor-pointer font-medium text-[11px]"
              title={isExpanded ? 'Collapse telemetry view' : 'Expand detailed system health metrics'}
            >
              <Gauge className={`w-3.5 h-3.5 ${hasAnyWarning ? 'text-rose-400' : 'text-emerald-400'}`} aria-hidden="true" />
              <span className="hidden sm:inline">{isExpanded ? 'Hide Details' : 'Telemetry'}</span>
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Expanded Telemetry Modal / Popover */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="mt-3 bg-zinc-950/95 border border-zinc-800 rounded-2xl p-4 sm:p-5 shadow-[0_20px_50px_rgba(0,0,0,0.8)] backdrop-blur-xl"
          >
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 mb-4 border-b border-zinc-850">
              <div className="flex items-center gap-3">
                <div
                  className={`p-2 rounded-xl border ${
                    hasAnyWarning
                      ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                      : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                  }`}
                >
                  {hasAnyWarning ? (
                    <AlertTriangle className="w-4 h-4 animate-pulse" aria-hidden="true" />
                  ) : (
                    <Activity className="w-4 h-4 animate-pulse" aria-hidden="true" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
                    System Health & Diagnostics Inspector
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded border uppercase ${
                        hasAnyWarning
                          ? 'text-rose-300 bg-rose-950/80 border-rose-700/70'
                          : 'text-emerald-400 bg-emerald-950/80 border-emerald-800/60'
                      }`}
                    >
                      {hasAnyWarning ? 'Alert Active' : 'Active Telemetry'}
                    </span>
                  </h3>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Live client-side performance instrumentation & edge server response latency
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                {/* Refresh rate selection */}
                <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 p-0.5 rounded-lg text-[10px]">
                  <button
                    type="button"
                    onClick={() => setRefreshInterval(1000)}
                    className={`px-2 py-1 rounded transition-colors cursor-pointer ${
                      refreshInterval === 1000 ? 'bg-zinc-800 text-white font-bold' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    1s
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefreshInterval(2000)}
                    className={`px-2 py-1 rounded transition-colors cursor-pointer ${
                      refreshInterval === 2000 ? 'bg-zinc-800 text-white font-bold' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    2s
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefreshInterval(5000)}
                    className={`px-2 py-1 rounded transition-colors cursor-pointer ${
                      refreshInterval === 5000 ? 'bg-zinc-800 text-white font-bold' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    5s
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefreshInterval(0)}
                    className={`px-2 py-1 rounded transition-colors cursor-pointer ${
                      refreshInterval === 0 ? 'bg-amber-950 text-amber-300 font-bold border border-amber-800/40' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    Pause
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsExpanded(false)}
                  aria-label="Close telemetry inspector"
                  className="p-1.5 rounded-lg hover:bg-zinc-900 text-zinc-500 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Metric Deep-Dives Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Card 1: Memory (RAM) */}
              <div
                className={`rounded-xl p-4 flex flex-col justify-between border transition-colors ${
                  isMemoryWarning
                    ? 'bg-rose-950/20 border-rose-500/60'
                    : 'bg-zinc-900/60 border-zinc-850'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <HardDrive
                        className={`w-4 h-4 ${isMemoryWarning ? 'text-rose-400' : 'text-emerald-400'}`}
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-zinc-200">Memory (RAM)</span>
                    </div>
                    <span className={`text-[10px] font-bold uppercase ${getStatusColor(effectiveMemStatus)}`}>
                      {effectiveMemStatus}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between mb-2">
                    <div className="text-2xl font-bold text-white tracking-tight">
                      {effectiveMemUsedMB}{' '}
                      <span className="text-xs font-normal text-zinc-500">MB Used</span>
                    </div>
                    <div className={`text-xs font-semibold ${getStatusColor(effectiveMemStatus)}`}>
                      {effectiveMemPercent}% of limit
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-2 bg-zinc-800/80 rounded-full overflow-hidden mb-3">
                    <div
                      className={`h-full ${getStatusBg(effectiveMemStatus)} transition-all duration-500`}
                      style={{ width: `${Math.min(100, effectiveMemPercent)}%` }}
                    />
                  </div>

                  {isMemoryWarning && (
                    <div className="mb-3 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-[10.5px] flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
                      <span>Alert: Usage above {MEMORY_WARNING_THRESHOLD}% threshold</span>
                    </div>
                  )}

                  <div className="space-y-1.5 text-[11px] text-zinc-400 pt-1 border-t border-zinc-800/60">
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Total Allocated:</span>
                      <span className="text-zinc-300">{telemetry.memory.totalMB} MB</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Heap Limit:</span>
                      <span className="text-zinc-300">{telemetry.memory.limitMB} MB</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">GC Pressure:</span>
                      <span
                        className={
                          isMemoryWarning
                            ? 'text-rose-400 font-semibold'
                            : effectiveMemPercent > 70
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                        }
                      >
                        {isMemoryWarning ? 'Critical / High' : effectiveMemPercent > 70 ? 'Elevated' : 'Low / Stable'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-800/60 flex items-center justify-between">
                  <span className="text-[10px] text-zinc-500 uppercase">Usage History</span>
                  <Sparkline 
                    data={telemetry.memory.history} 
                    color={isMemoryWarning ? '#f43f5e' : '#10b981'} 
                    height={22} 
                    width={90} 
                    maxVal={100}
                  />
                </div>
              </div>

              {/* Card 2: CPU Load Approximation */}
              <div
                className={`rounded-xl p-4 flex flex-col justify-between border transition-colors ${
                  isCpuWarning
                    ? 'bg-rose-950/20 border-rose-500/60'
                    : 'bg-zinc-900/60 border-zinc-850'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Cpu
                        className={`w-4 h-4 ${isCpuWarning ? 'text-rose-400' : 'text-cyan-400'}`}
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-zinc-200">CPU Load (Approx)</span>
                    </div>
                    <span className={`text-[10px] font-bold uppercase ${getStatusColor(effectiveCpuStatus)}`}>
                      {effectiveCpuStatus}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between mb-2">
                    <div className="text-2xl font-bold text-white tracking-tight">
                      {effectiveCpuLoad}%{' '}
                      <span className="text-xs font-normal text-zinc-500">Thread Load</span>
                    </div>
                    <div className="text-xs font-semibold text-cyan-400">
                      {telemetry.cpu.fps} FPS
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-2 bg-zinc-800/80 rounded-full overflow-hidden mb-3">
                    <div
                      className={`h-full ${getStatusBg(effectiveCpuStatus)} transition-all duration-500`}
                      style={{ width: `${Math.min(100, effectiveCpuLoad)}%` }}
                    />
                  </div>

                  {isCpuWarning && (
                    <div className="mb-3 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-[10.5px] flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
                      <span>Alert: Load exceeds {CPU_WARNING_THRESHOLD}% threshold</span>
                    </div>
                  )}

                  <div className="space-y-1.5 text-[11px] text-zinc-400 pt-1 border-t border-zinc-800/60">
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Alert Threshold:</span>
                      <span className="text-zinc-300">&gt; {CPU_WARNING_THRESHOLD}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Target Refresh:</span>
                      <span className="text-zinc-300">60 Hz / 16.6ms</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Compute State:</span>
                      <span
                        className={
                          isCpuWarning
                            ? 'text-rose-400 font-semibold'
                            : effectiveCpuLoad > 50
                            ? 'text-amber-400'
                            : 'text-cyan-400'
                        }
                      >
                        {isCpuWarning ? 'Saturated / Contention' : effectiveCpuLoad > 50 ? 'Elevated Load' : 'Optimal Concurrency'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-800/60 flex items-center justify-between">
                  <span className="text-[10px] text-zinc-500 uppercase">Load History</span>
                  <Sparkline 
                    data={telemetry.cpu.history} 
                    color={isCpuWarning ? '#f43f5e' : '#06b6d4'} 
                    height={22} 
                    width={90} 
                    maxVal={100}
                  />
                </div>
              </div>

              {/* Card 3: Network Latency Status */}
              <div className="bg-zinc-900/60 border border-zinc-850 rounded-xl p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Wifi className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                      <span className="font-semibold text-zinc-200">Network Latency</span>
                    </div>
                    <span className={`text-[10px] font-bold uppercase ${getStatusColor(telemetry.latency.status)}`}>
                      {telemetry.latency.status}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between mb-2">
                    <div className="text-2xl font-bold text-white tracking-tight">
                      {telemetry.latency.currentMs}{' '}
                      <span className="text-xs font-normal text-zinc-500">ms Round-Trip</span>
                    </div>
                    <div className="text-xs text-zinc-400">
                      Avg: <span className="text-emerald-400 font-semibold">{telemetry.latency.avgMs} ms</span>
                    </div>
                  </div>

                  {/* Latency Range Meter */}
                  <div className="w-full h-2 bg-zinc-800/80 rounded-full overflow-hidden mb-3">
                    <div
                      className={`h-full ${getStatusBg(telemetry.latency.status)} transition-all duration-500`}
                      style={{ width: `${Math.min(100, (telemetry.latency.currentMs / 250) * 100)}%` }}
                    />
                  </div>

                  <div className="space-y-1.5 text-[11px] text-zinc-400 pt-1 border-t border-zinc-800/60">
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Min / Max Ping:</span>
                      <span className="text-zinc-300">{telemetry.latency.minMs} ms / {telemetry.latency.maxMs} ms</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Node Target:</span>
                      <span className="text-zinc-300 truncate max-w-[140px]">{telemetry.server.nodeName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Server Uptime:</span>
                      <span className="text-emerald-400">{formatUptime(telemetry.server.uptimeSeconds)}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-800/60 flex items-center justify-between">
                  <span className="text-[10px] text-zinc-500 uppercase">Ping History</span>
                  <Sparkline 
                    data={telemetry.latency.history} 
                    color="#10b981" 
                    height={22} 
                    width={90} 
                    maxVal={150}
                  />
                </div>
              </div>
            </div>

            {/* Bottom Status Row */}
            <div className="mt-4 pt-3 border-t border-zinc-850 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-zinc-500">
              <div className="flex items-center gap-2">
                <Server className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                <span>Node: <strong className="text-zinc-300">{telemetry.server.nodeName}</strong></span>
                <span>·</span>
                <span>Last Updated: <span className="text-zinc-300">{telemetry.latency.lastPingTime}</span></span>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-end">
                {hasAnyWarning ? (
                  <span className="flex items-center gap-1.5 text-rose-400 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    Threshold Alert Active ({[isCpuWarning && 'CPU >85%', isMemoryWarning && 'RAM >90%'].filter(Boolean).join(', ')})
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> All System Invariants nominal
                  </span>
                )}
                <button
                  type="button"
                  onClick={cycleDiagnosticTest}
                  className={`px-2.5 py-1 rounded-md border transition-colors cursor-pointer text-[10px] ${
                    diagnosticAlertOverride !== 'none'
                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-200 hover:bg-amber-500/30 font-semibold'
                      : 'bg-zinc-900 hover:bg-zinc-850 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                  title="Cycle threshold alert simulation (CPU >85%, RAM >90%, Both, or Off)"
                >
                  {diagnosticAlertOverride === 'none'
                    ? 'Test Alerts'
                    : `Test: ${diagnosticAlertOverride.toUpperCase()} (Cycle)`}
                </button>
                <button
                  type="button"
                  onClick={pingServer}
                  disabled={isRefreshing}
                  className="px-2.5 py-1 rounded-md bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 text-zinc-300 hover:text-white transition-colors cursor-pointer text-[10px]"
                >
                  {isRefreshing ? 'Testing...' : 'Run Test Ping'}
                </button>
                {onExportCsv && (
                  <button
                    type="button"
                    onClick={onExportCsv}
                    aria-label="Export telemetry and event logs as CSV"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 hover:text-emerald-200 transition-colors cursor-pointer text-[10px] font-semibold"
                  >
                    <FileSpreadsheet className="w-3 h-3" aria-hidden="true" />
                    <span>Export CSV</span>
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SystemHealthMonitor;
