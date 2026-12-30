/**
 * Integration plugin boundary (CAP-009, REQ-018, REQ-019).
 * Isolates external data import/export adapters from core simulation execution.
 * No third-party code execution or open marketplace.
 */

import type { ProjectRecord, SimulationResult } from '../domain/types';
import { parseProjectJson, serializeProject } from '../persistence/storage';

export interface IntegrationMetadata {
  id: string;
  name: string;
  version: string;
  supportedFormatVersion: number;
  permissions: Array<'read_project' | 'write_export' | 'read_results'>;
  description: string;
}

export interface IntegrationResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  remediation?: string;
}

export interface IntegrationAdapter<TInput, TOutput> {
  metadata: IntegrationMetadata;
  execute(input: TInput, grantedPermissions: string[]): IntegrationResult<TOutput>;
}

function hasPermissions(required: string[], granted: string[]): boolean {
  return required.every((perm) => granted.includes(perm));
}

export const jsonProjectExportAdapter: IntegrationAdapter<ProjectRecord, string> = {
  metadata: {
    id: 'builtin.json-export',
    name: 'JSON Project Export',
    version: '1.0.0',
    supportedFormatVersion: 1,
    permissions: ['read_project', 'write_export'],
    description: 'Exports a validated versioned JSON file containing the model, rules, and scenarios.',
  },
  execute(project, grantedPermissions) {
    if (!hasPermissions(this.metadata.permissions, grantedPermissions)) {
      return {
        ok: false,
        error: 'Permission denied for JSON project export.',
        remediation: 'Confirm the export permission prompt to generate the file.',
      };
    }
    try {
      return { ok: true, data: serializeProject(project) };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Serialization failed.',
        remediation: 'Ensure the active project contains valid data before exporting.',
      };
    }
  },
};

export const jsonProjectImportAdapter: IntegrationAdapter<string, ProjectRecord> = {
  metadata: {
    id: 'builtin.json-import',
    name: 'JSON Project Import',
    version: '1.0.0',
    supportedFormatVersion: 1,
    permissions: ['read_project'],
    description: 'Validates and loads an external Runledger JSON file without mutating your active project on failure.',
  },
  execute(rawJson, grantedPermissions) {
    if (!hasPermissions(this.metadata.permissions, grantedPermissions)) {
      return {
        ok: false,
        error: 'Permission denied for JSON project import.',
        remediation: 'Grant read permission to validate and import the file.',
      };
    }
    const parsed = parseProjectJson(rawJson);
    if (!parsed.ok) {
      return {
        ok: false,
        error: parsed.message,
        remediation: parsed.remediation,
      };
    }
    return {
      ok: true,
      data: {
        ...parsed.data,
        id: `proj-imp-${Date.now().toString(36)}`,
        updatedAt: new Date().toISOString(),
      },
    };
  },
};

function csvEscape(value: string | number | boolean | undefined): string {
  const s = value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const csvEventHistoryExportAdapter: IntegrationAdapter<SimulationResult, string> = {
  metadata: {
    id: 'builtin.csv-events-export',
    name: 'CSV Event History Export',
    version: '1.0.0',
    supportedFormatVersion: 1,
    permissions: ['read_results', 'write_export'],
    description: 'Exports the ordered event history of a simulation run as CSV.',
  },
  execute(result, grantedPermissions) {
    if (!hasPermissions(this.metadata.permissions, grantedPermissions)) {
      return {
        ok: false,
        error: 'Permission denied for CSV export.',
        remediation: 'Confirm permission to export event history.',
      };
    }
    const header = [
      'sequence',
      'event_id',
      'timestamp_hours',
      'hour_bucket',
      'priority',
      'event_type',
      'component',
      'order_id',
      'outcome',
      'inventory_after',
      'summary',
    ].join(',');
    const rows = result.events.map((e) =>
      [
        e.sequence,
        e.eventId,
        e.timestampHours,
        e.hourBucket,
        e.priority,
        e.eventType,
        e.componentName,
        e.orderId ?? '',
        e.outcome,
        e.inventoryAfter ?? '',
        e.summary,
      ]
        .map(csvEscape)
        .join(',')
    );
    return { ok: true, data: [header, ...rows].join('\n') };
  },
};
