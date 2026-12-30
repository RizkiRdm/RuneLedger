/**
 * Pure bidirectional adapter between Runledger's domain BusinessModel and React Flow nodes/edges.
 * Keeps React Flow strictly inside the UI layer while preserving JSON format v1 compatibility.
 */

import { arePortsCompatible, COMPONENT_CATALOG } from './components';
import type {
  BusinessModel,
  ComponentType,
  Connection,
  DemandSourceConfig,
  InventoryConfig,
  LedgerConfig,
  ModelComponent,
  PaymentConfig,
  ProcessorConfig,
} from './types';

export const FLOW_SNAP_GRID = 20;

export interface FlowNodeData extends Record<string, unknown> {
  componentId: string;
  componentType: ComponentType;
  label: string;
  categoryLabel: string;
  metricPreview: string;
  hasError: boolean;
  isSelected: boolean;
  isPlaybackActive: boolean;
  playbackOutcome: string | null;
  playbackCount: number;
  inPorts: Array<{ id: string; label: string; dataType: string }>;
  outPorts: Array<{ id: string; label: string; dataType: string }>;
}

export interface FlowNodeDescriptor {
  id: string;
  type: 'businessNode';
  position: { x: number; y: number };
  data: FlowNodeData;
}

export interface FlowEdgeDescriptor {
  id: string;
  source: string;
  sourceHandle: string;
  target: string;
  targetHandle: string;
  type: 'smoothstep';
  animated: boolean;
  data: {
    connectionId: string;
    isActive: boolean;
    outcome: string | null;
  };
}

export interface FlowPlaybackVisualState {
  activeComponentIds: Set<string>;
  activeEdgeIds: Set<string>;
  outcome: string | null;
  nodeCounts: Record<string, number>;
}

export function snapFlowPosition(
  pos: { x: number; y: number },
  grid: number = FLOW_SNAP_GRID
): { x: number; y: number } {
  return {
    x: Math.round(pos.x / grid) * grid,
    y: Math.round(pos.y / grid) * grid,
  };
}

export function getComponentMetricPreview(comp: ModelComponent): string {
  switch (comp.type) {
    case 'demand_source': {
      const c = comp.config as DemandSourceConfig;
      const patternSuffix = c.arrivalPattern === 'launch_spike' ? ' · launch wave' : '';
      return `${c.totalOrders} orders / ${c.arrivalWindowHours}h${patternSuffix}`;
    }
    case 'inventory': {
      const c = comp.config as InventoryConfig;
      return `${c.initialStock} units${c.allowOversell ? ' · oversell ON' : ''}`;
    }
    case 'processor': {
      const c = comp.config as ProcessorConfig;
      return `${c.capacityPerHour} orders/hr`;
    }
    case 'payment': {
      const c = comp.config as PaymentConfig;
      return `${(c.failureProbability * 100).toFixed(1)}% fail prob`;
    }
    case 'ledger': {
      const c = comp.config as LedgerConfig;
      return `${c.currency} · fixed $${c.fixedOperatingCost}`;
    }
  }
}

export function modelToFlowGraph(
  model: BusinessModel,
  options: {
    selectedId?: string | null;
    errorComponentIds?: Set<string>;
    playback?: FlowPlaybackVisualState | null;
  } = {}
): { nodes: FlowNodeDescriptor[]; edges: FlowEdgeDescriptor[] } {
  const { selectedId = null, errorComponentIds, playback } = options;

  const nodes: FlowNodeDescriptor[] = model.components.map((comp) => {
    const def = COMPONENT_CATALOG[comp.type];
    const inPorts = def.ports
      .filter((p) => p.direction === 'in')
      .map((p) => ({ id: p.id, label: p.label, dataType: p.dataType }));
    const outPorts = def.ports
      .filter((p) => p.direction === 'out')
      .map((p) => ({ id: p.id, label: p.label, dataType: p.dataType }));
    const isPlaybackActive = Boolean(playback?.activeComponentIds.has(comp.id));

    return {
      id: comp.id,
      type: 'businessNode',
      position: { x: comp.position.x, y: comp.position.y },
      data: {
        componentId: comp.id,
        componentType: comp.type,
        label: comp.name,
        categoryLabel: def.label,
        metricPreview: getComponentMetricPreview(comp),
        hasError: Boolean(errorComponentIds?.has(comp.id)),
        isSelected: comp.id === selectedId,
        isPlaybackActive,
        playbackOutcome: isPlaybackActive ? (playback?.outcome ?? 'ok') : null,
        playbackCount: playback?.nodeCounts[comp.id] ?? 0,
        inPorts,
        outPorts,
      },
    };
  });

  const validIds = new Set(model.components.map((c) => c.id));
  const edges: FlowEdgeDescriptor[] = model.connections
    .filter((conn) => validIds.has(conn.sourceComponentId) && validIds.has(conn.targetComponentId))
    .map((conn) => {
      const isActive = Boolean(playback?.activeEdgeIds.has(conn.id));
      return {
        id: conn.id,
        source: conn.sourceComponentId,
        sourceHandle: conn.sourcePortId,
        target: conn.targetComponentId,
        targetHandle: conn.targetPortId,
        type: 'smoothstep',
        animated: isActive,
        data: {
          connectionId: conn.id,
          isActive,
          outcome: isActive ? (playback?.outcome ?? 'ok') : null,
        },
      };
    });

  return { nodes, edges };
}

export function validateFlowConnection(
  model: BusinessModel,
  params: {
    source?: string | null;
    sourceHandle?: string | null;
    target?: string | null;
    targetHandle?: string | null;
  }
): { ok: true; connection: Omit<Connection, 'id'> } | { ok: false; reason: string } {
  const { source, sourceHandle, target, targetHandle } = params;
  if (!source || !target) {
    return { ok: false, reason: 'Select both a source and target node to connect.' };
  }
  if (source === target) {
    return { ok: false, reason: 'A component cannot connect to itself.' };
  }

  const srcComp = model.components.find((c) => c.id === source);
  const tgtComp = model.components.find((c) => c.id === target);
  if (!srcComp || !tgtComp) {
    return { ok: false, reason: 'One of the connected components no longer exists.' };
  }

  const resolvedSourcePort =
    sourceHandle ?? COMPONENT_CATALOG[srcComp.type].ports.find((p) => p.direction === 'out')?.id;
  const resolvedTargetPort =
    targetHandle ?? COMPONENT_CATALOG[tgtComp.type].ports.find((p) => p.direction === 'in')?.id;

  if (!resolvedSourcePort || !resolvedTargetPort) {
    return { ok: false, reason: 'Missing compatible output or input port.' };
  }

  const compat = arePortsCompatible(srcComp.type, resolvedSourcePort, tgtComp.type, resolvedTargetPort);
  if (!compat.compatible) {
    return { ok: false, reason: compat.reason ?? 'Incompatible ports.' };
  }

  const exists = model.connections.some(
    (c) =>
      c.sourceComponentId === source &&
      c.sourcePortId === resolvedSourcePort &&
      c.targetComponentId === target &&
      c.targetPortId === resolvedTargetPort
  );
  if (exists) {
    return { ok: false, reason: 'That connection already exists.' };
  }

  return {
    ok: true,
    connection: {
      sourceComponentId: source,
      sourcePortId: resolvedSourcePort,
      targetComponentId: target,
      targetPortId: resolvedTargetPort,
    },
  };
}
