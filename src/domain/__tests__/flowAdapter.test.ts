import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createProjectFromTemplate } from '../templates';
import {
  modelToFlowGraph,
  snapFlowPosition,
  validateFlowConnection,
} from '../flowAdapter';

describe('flowAdapter', () => {
  it('maps domain components and connections to React Flow nodes and edges with active playback state', () => {
    const project = createProjectFromTemplate('online_store', 'test-flow-map');
    const demand = project.model.components.find((c) => c.type === 'demand_source')!;
    const firstConn = project.model.connections[0];

    const graph = modelToFlowGraph(project.model, {
      selectedId: demand.id,
      playback: {
        activeComponentIds: new Set([demand.id]),
        activeEdgeIds: new Set([firstConn.id]),
        outcome: 'fulfilled',
        nodeCounts: { [demand.id]: 100 },
      },
    });

    assert.equal(graph.nodes.length, project.model.components.length);
    assert.equal(graph.edges.length, project.model.connections.length);

    const demandNode = graph.nodes.find((n) => n.id === demand.id)!;
    assert.equal(demandNode.data.isSelected, true);
    assert.equal(demandNode.data.isPlaybackActive, true);
    assert.equal(demandNode.data.playbackCount, 100);

    const activeEdge = graph.edges.find((e) => e.id === firstConn.id)!;
    assert.equal(activeEdge.animated, true);
    assert.equal(activeEdge.data.isActive, true);
  });

  it('rejects self-loops, duplicates, and incompatible port connections', () => {
    const project = createProjectFromTemplate('online_store', 'test-flow-val');
    const demand = project.model.components.find((c) => c.type === 'demand_source')!;
    const inventory = project.model.components.find((c) => c.type === 'inventory')!;
    const ledger = project.model.components.find((c) => c.type === 'ledger')!;

    const selfLoop = validateFlowConnection(project.model, {
      source: inventory.id,
      sourceHandle: 'alloc_out',
      target: inventory.id,
      targetHandle: 'orders_in',
    });
    assert.equal(selfLoop.ok, false);

    const duplicate = validateFlowConnection(project.model, {
      source: demand.id,
      sourceHandle: 'orders_out',
      target: inventory.id,
      targetHandle: 'orders_in',
    });
    assert.equal(duplicate.ok, false);

    const incompatible = validateFlowConnection(project.model, {
      source: demand.id,
      sourceHandle: 'orders_out',
      target: ledger.id,
      targetHandle: 'settled_in',
    });
    assert.equal(incompatible.ok, false);
  });

  it('snaps coordinates cleanly to 20px grid', () => {
    assert.deepEqual(snapFlowPosition({ x: 31, y: 49 }), { x: 40, y: 40 });
    assert.deepEqual(snapFlowPosition({ x: 10, y: 29 }), { x: 20, y: 20 });
  });
});
