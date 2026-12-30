/**
 * Built-in business component catalog (CAP-002).
 * Each component defines explicit ports, defaults, metadata, and compatibility rules.
 */

import type {
  ComponentConfigMap,
  ComponentPort,
  ComponentType,
  ModelComponent,
} from './types';

export interface ComponentDefinition<T extends ComponentType = ComponentType> {
  type: T;
  label: string;
  shortRole: string;
  description: string;
  schemaVersion: number;
  ports: ComponentPort[];
  defaultConfig: ComponentConfigMap[T];
}

export const COMPONENT_CATALOG: { [K in ComponentType]: ComponentDefinition<K> } = {
  demand_source: {
    type: 'demand_source',
    label: 'Demand Source',
    shortRole: 'Generates customer orders over time',
    description:
      'Schedules incoming customer order events across a configured arrival window.',
    schemaVersion: 1,
    ports: [
      { id: 'orders_out', label: 'Orders', direction: 'out', dataType: 'order' },
    ],
    defaultConfig: {
      totalOrders: 100,
      arrivalWindowHours: 10,
      orderQuantity: 1,
      arrivalPattern: 'uniform',
    },
  },
  inventory: {
    type: 'inventory',
    label: 'Inventory Resource',
    shortRole: 'Tracks stock levels and unit costs',
    description:
      'Checks stock availability, deducts fulfilled units, and enforces or tests oversell behavior.',
    schemaVersion: 1,
    ports: [
      { id: 'orders_in', label: 'Orders', direction: 'in', dataType: 'order' },
      { id: 'alloc_out', label: 'Allocated', direction: 'out', dataType: 'allocation' },
    ],
    defaultConfig: {
      initialStock: 20,
      unitCost: 20,
      unitPrice: 45,
      allowOversell: false,
      restockThreshold: 0,
      restockQuantity: 0,
      enableAutoRestock: false,
      restockLeadTimeHours: 1,
      restockCostPerBatch: 0,
    },
  },
  processor: {
    type: 'processor',
    label: 'Order Processor',
    shortRole: 'Applies hourly service capacity limits',
    description:
      'Queues and processes allocated orders up to the configured hourly throughput limit.',
    schemaVersion: 1,
    ports: [
      { id: 'alloc_in', label: 'Allocated', direction: 'in', dataType: 'allocation' },
      { id: 'payment_out', label: 'Processed', direction: 'out', dataType: 'payment' },
    ],
    defaultConfig: {
      capacityPerHour: 10,
      serviceMinutes: 6,
      queueLimit: 250,
      enforceHardCapacity: true,
    },
  },
  payment: {
    type: 'payment',
    label: 'Payment Outcome',
    shortRole: 'Samples Bernoulli success or failure',
    description:
      'Evaluates transaction settlement using a seeded Bernoulli failure probability.',
    schemaVersion: 1,
    ports: [
      { id: 'payment_in', label: 'Processed', direction: 'in', dataType: 'payment' },
      { id: 'settled_out', label: 'Settled', direction: 'out', dataType: 'settlement' },
    ],
    defaultConfig: {
      failureProbability: 0.05,
      processingFee: 2,
      retryOnFailure: false,
      maxPaymentRetries: 1,
      retryDelayHours: 0.25,
    },
  },
  ledger: {
    type: 'ledger',
    label: 'Cost & Revenue Ledger',
    shortRole: 'Records revenue, fees, and margins',
    description:
      'Aggregates gross revenue from paid fulfilled orders against unit, fee, fixed, and penalty costs.',
    schemaVersion: 1,
    ports: [
      { id: 'settled_in', label: 'Settled', direction: 'in', dataType: 'settlement' },
    ],
    defaultConfig: {
      fixedOperatingCost: 120,
      currency: 'USD',
      rejectedOrderPenalty: 0,
      refundProbability: 0,
      restockOnReturn: false,
      refundWindowHours: 1,
    },
  },
};

export const COMPONENT_TYPE_LIST: ComponentType[] = [
  'demand_source',
  'inventory',
  'processor',
  'payment',
  'ledger',
];

export function getComponentPort(
  componentType: ComponentType,
  portId: string
): ComponentPort | undefined {
  return COMPONENT_CATALOG[componentType].ports.find((p) => p.id === portId);
}

export function arePortsCompatible(
  sourceType: ComponentType,
  sourcePortId: string,
  targetType: ComponentType,
  targetPortId: string
): { compatible: boolean; reason?: string } {
  const sourcePort = getComponentPort(sourceType, sourcePortId);
  const targetPort = getComponentPort(targetType, targetPortId);

  if (!sourcePort) {
    return { compatible: false, reason: `Unknown source port "${sourcePortId}".` };
  }
  if (!targetPort) {
    return { compatible: false, reason: `Unknown target port "${targetPortId}".` };
  }
  if (sourcePort.direction !== 'out') {
    return { compatible: false, reason: `"${sourcePort.label}" is an input port and cannot start a connection.` };
  }
  if (targetPort.direction !== 'in') {
    return { compatible: false, reason: `"${targetPort.label}" is an output port and cannot receive a connection.` };
  }
  if (sourcePort.dataType !== targetPort.dataType) {
    return {
      compatible: false,
      reason: `Cannot connect ${sourcePort.dataType} output to ${targetPort.dataType} input.`,
    };
  }
  return { compatible: true };
}

export function createComponentInstance<T extends ComponentType>(
  type: T,
  id: string,
  position: { x: number; y: number },
  name?: string
): ModelComponent<T> {
  const definition = COMPONENT_CATALOG[type];
  return {
    id,
    type,
    name: name ?? definition.label,
    schemaVersion: definition.schemaVersion,
    position,
    config: structuredClone(definition.defaultConfig),
  };
}
