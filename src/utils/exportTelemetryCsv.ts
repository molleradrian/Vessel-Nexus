import type { LogEvent } from '../components/SystemEventLog';
import type { HealthData } from '../components/SystemHealthMonitor';
import { CANON_DATA } from '../constants';

export interface OperationalTelemetry {
  activeView: string;
  autoCycleOps: boolean;
  cycleCount: number;
  cycleCountdown: number;
  cycleDuration: number;
  currentPhase: { name: string; label: string };
  timeLeft: { d: number; h: number; m: number; s: number } | null;
}

export interface CsvExportPayload {
  logs: LogEvent[];
  health: HealthData | null;
  operational?: OperationalTelemetry;
}

function sanitizeFormulaCell(value: string): string {
  // Neutralize spreadsheet formula triggers on non-numeric strings
  if (/^[=+\-@\t\r]/.test(value) && Number.isNaN(Number(value))) {
    return `'${value}`;
  }
  return value;
}

function escapeCsvCell(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  const str = sanitizeFormulaCell(String(raw));
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvRow(cells: unknown[]): string {
  return cells.map(escapeCsvCell).join(',');
}

export function buildTelemetryAndLogsCsv({
  logs,
  health,
  operational,
}: CsvExportPayload): string {
  const exportedAt = new Date().toISOString();
  const rows: string[] = [];

  rows.push(
    toCsvRow([
      'record_type',
      'timestamp',
      'category_or_metric',
      'code_or_status',
      'value',
      'unit_or_detail',
      'message_or_context',
    ])
  );

  // 1. Live System Health Telemetry Snapshot
  if (health) {
    rows.push(
      toCsvRow([
        'TELEMETRY',
        exportedAt,
        'server_node',
        health.server.online ? 'ONLINE' : 'OFFLINE',
        health.server.nodeName,
        `uptime_${health.server.uptimeSeconds}s`,
        `System health heartbeat at ${health.latency.lastPingTime}`,
      ])
    );

    rows.push(
      toCsvRow([
        'TELEMETRY',
        exportedAt,
        'memory_used',
        health.memory.status.toUpperCase(),
        health.memory.usedMB,
        'MB',
        `${health.memory.percent}% of ${health.memory.limitMB} MB limit (total allocated ${health.memory.totalMB} MB)`,
      ])
    );

    rows.push(
      toCsvRow([
        'TELEMETRY',
        exportedAt,
        'cpu_thread_load',
        health.cpu.status.toUpperCase(),
        health.cpu.loadPercent,
        '%',
        `${health.cpu.fps} FPS main-thread frame rate`,
      ])
    );

    rows.push(
      toCsvRow([
        'TELEMETRY',
        exportedAt,
        'network_latency_rtt',
        health.latency.status.toUpperCase(),
        health.latency.currentMs,
        'ms',
        `min=${health.latency.minMs}ms avg=${health.latency.avgMs}ms max=${health.latency.maxMs}ms lastPing=${health.latency.lastPingTime}`,
      ])
    );

    // Recent telemetry history series
    health.memory.history.forEach((pct, idx) => {
      rows.push(
        toCsvRow([
          'TELEMETRY_SERIES',
          exportedAt,
          'memory_percent_history',
          `sample_${idx + 1}`,
          pct,
          '%',
          'RAM usage % sample',
        ])
      );
    });

    health.cpu.history.forEach((load, idx) => {
      rows.push(
        toCsvRow([
          'TELEMETRY_SERIES',
          exportedAt,
          'cpu_load_history',
          `sample_${idx + 1}`,
          load,
          '%',
          'CPU thread load % sample',
        ])
      );
    });

    health.latency.history.forEach((ms, idx) => {
      rows.push(
        toCsvRow([
          'TELEMETRY_SERIES',
          exportedAt,
          'latency_rtt_history',
          `sample_${idx + 1}`,
          ms,
          'ms',
          'Server ping RTT sample',
        ])
      );
    });
  }

  // 2. Operational & Mission Telemetry
  if (operational) {
    rows.push(
      toCsvRow([
        'TELEMETRY',
        exportedAt,
        'operational_cycle',
        operational.autoCycleOps ? 'ACO_ACTIVE' : 'ACO_PAUSED',
        operational.cycleCount,
        `next_${operational.cycleCountdown}s_of_${operational.cycleDuration}s`,
        `Phase=${operational.currentPhase.name} (${operational.currentPhase.label}) | ActiveView=${operational.activeView}`,
      ])
    );

    const countdownStr = operational.timeLeft
      ? `${operational.timeLeft.d}d ${operational.timeLeft.h}h ${operational.timeLeft.m}m ${operational.timeLeft.s}s`
      : 'TARGET_REACHED';

    rows.push(
      toCsvRow([
        'TELEMETRY',
        exportedAt,
        'mission_countdown',
        CANON_DATA.mission_vector.status,
        countdownStr,
        CANON_DATA.mission_vector.target_date,
        `Utopia Planitia (${CANON_DATA.mission_vector.coordinates}) | Canon v${CANON_DATA.meta.version}`,
      ])
    );
  }

  // 3. SystemEventLog History
  logs.forEach((log) => {
    rows.push(
      toCsvRow([
        'EVENT_LOG',
        log.timestamp,
        log.type,
        log.code || '',
        log.id,
        'session_event',
        log.message,
      ])
    );
  });

  return rows.join('\r\n');
}

export function downloadTelemetryAndLogsCsv(payload: CsvExportPayload): string {
  const csvContent = buildTelemetryAndLogsCsv(payload);
  // Prepend UTF-8 BOM for seamless Excel compatibility
  const blob = new Blob(['\uFEFF' + csvContent], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const fileStamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `vessel_nexus_logs_telemetry_${fileStamp}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return filename;
}
