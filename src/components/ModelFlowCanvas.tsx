/**
 * Interactive React Flow canvas for the Model Builder (desktop & optional mobile diagram view).
 * Uses Motion for smooth node activation feedback and traveling edge pulses during live playback.
 */

import '@xyflow/react/dist/style.css';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  getSmoothStepPath,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection as RFConnection,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  type NodeTypes,
  type OnNodeDrag,
  type OnNodesChange,
  type EdgeTypes,
} from '@xyflow/react';
import { motion, useReducedMotion } from 'motion/react';
import { GripVertical, Maximize2, X } from 'lucide-react';
import {
  FLOW_SNAP_GRID,
  modelToFlowGraph,
  snapFlowPosition,
  validateFlowConnection,
  type FlowNodeData,
  type FlowPlaybackVisualState,
} from '../domain/flowAdapter';
import type { BusinessModel } from '../domain/types';
import type { PlaybackSpeed } from '../engine/playback';
import type { CompiledJuiceFrame } from '../engine/tokenJourneys';
import { AnimeTokenOverlay } from './AnimeTokenOverlay';

export interface ModelFlowCanvasProps {
  model: BusinessModel;
  selectedId: string | null;
  errorComponentIds: Set<string>;
  playback: FlowPlaybackVisualState | null;
  isPlaybackActive: boolean;
  juiceFrame?: CompiledJuiceFrame | null;
  playbackSpeed?: PlaybackSpeed;
  isPlaybackPaused?: boolean;
  onSelectComponent: (componentId: string) => void;
  onMoveComponent: (
    componentId: string,
    position: { x: number; y: number },
    commitOptions: { recordHistory: boolean; historyBaseline?: BusinessModel }
  ) => void;
  onConnectComponents: (connection: {
    sourceComponentId: string;
    sourcePortId: string;
    targetComponentId: string;
    targetPortId: string;
  }) => void;
  onDeleteConnection: (connectionId: string) => void;
  onConnectFeedback: (message: string) => void;
}

type RFBusinessNode = Node<FlowNodeData & { queueDepth?: number }, 'businessNode'>;
type RFBusinessEdge = Edge<{
  connectionId: string;
  isActive: boolean;
  outcome: string | null;
  onDelete?: (id: string) => void;
  showControls?: boolean;
}>;

function getOutcomeAccent(outcome: string | null): {
  stroke: string;
  ring: string;
  pulseBg: string;
  countBg: string;
} {
  if (outcome === 'violation') {
    return {
      stroke: '#dc2626',
      ring: 'ring-2 ring-[#dc2626]',
      pulseBg: '#dc2626',
      countBg: 'bg-[#fef2f2] text-[#991b1b] border-[#fecaca]',
    };
  }
  if (outcome === 'payment_failed') {
    return {
      stroke: '#f59e0b',
      ring: 'ring-2 ring-[#f59e0b]',
      pulseBg: '#f59e0b',
      countBg: 'bg-[#fffbeb] text-[#92400e] border-[#fde68a]',
    };
  }
  if (outcome === 'rejected') {
    return {
      stroke: '#737373',
      ring: 'ring-2 ring-[#737373]',
      pulseBg: '#525252',
      countBg: 'bg-[#f5f5f5] text-[#171717] border-[#e5e5e5]',
    };
  }
  return {
    stroke: '#0284c7',
    ring: 'ring-2 ring-[#0284c7]',
    pulseBg: '#0284c7',
    countBg: 'bg-[#f0f9ff] text-[#0369a1] border-[#bae6fd]',
  };
}

function BusinessFlowNode({ data }: NodeProps<RFBusinessNode>) {
  const prefersReduced = useReducedMotion();
  const accent = getOutcomeAccent(data.playbackOutcome);
  const borderClass = data.hasError
    ? 'ring-2 ring-[#dc2626]'
    : data.isPlaybackActive
      ? accent.ring
      : data.isSelected
        ? 'ring-2 ring-black'
        : 'border border-[#e5e5e5]';

  return (
    <motion.div
      animate={
        data.isPlaybackActive && !prefersReduced
          ? { scale: 1.03, y: -1 }
          : { scale: 1, y: 0 }
      }
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={`bezel-outer-sm relative w-[224px] text-left transition-shadow ${borderClass}`}
    >
      <div className="bezel-inner-sm relative p-3.5">
        {/* Input handles on left edge */}
        {data.inPorts.map((port, idx) => (
          <Handle
            key={port.id}
            id={port.id}
            type="target"
            position={Position.Left}
            style={{
              top: `${((idx + 1) / (data.inPorts.length + 1)) * 100}%`,
              width: 12,
              height: 12,
              background: '#ffffff',
              border: '2px solid #171717',
            }}
            title={`Input: ${port.label} (${port.dataType})`}
          />
        ))}

        {/* Output handles on right edge */}
        {data.outPorts.map((port, idx) => (
          <Handle
            key={port.id}
            id={port.id}
            type="source"
            position={Position.Right}
            style={{
              top: `${((idx + 1) / (data.outPorts.length + 1)) * 100}%`,
              width: 12,
              height: 12,
              background: '#171717',
              border: '2px solid #ffffff',
            }}
            title={`Output: ${port.label} (${port.dataType})`}
          />
        ))}

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[10px] font-medium uppercase tracking-[0.14em] text-[#737373]">
              {data.categoryLabel}
            </div>
            <div className="mt-0.5 truncate text-[14px] font-semibold leading-snug text-black">
              {data.label}
            </div>
          </div>
          <GripVertical
            className="mt-0.5 h-4 w-4 shrink-0 text-[#a3a3a3]"
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#f0f0f0] pt-2">
          <span className="truncate text-[12px] text-[#525252] tabular-nums">
            {data.metricPreview}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            {typeof data.queueDepth === 'number' && data.queueDepth > 0 && (
              <span
                aria-label={`Queue depth ${data.queueDepth}`}
                className="inline-flex items-center gap-0.5"
              >
                {Array.from({ length: Math.min(4, data.queueDepth) }).map((_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 w-1.5 rounded-full ${
                      data.queueDepth && data.queueDepth >= 4 ? 'bg-[#d97706]' : 'bg-[#0284c7]/70'
                    }`}
                  />
                ))}
              </span>
            )}
            {data.playbackCount > 0 && (
              <motion.span
                key={data.playbackCount}
                initial={prefersReduced ? false : { scale: 0.85, opacity: 0.6 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.16 }}
                className={`shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums ${accent.countBg}`}
              >
                {data.playbackCount}
              </motion.span>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function SimulationFlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<RFBusinessEdge>) {
  const prefersReduced = useReducedMotion();
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });

  const isActive = Boolean(data?.isActive);
  const accent = getOutcomeAccent(data?.outcome ?? null);

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: isActive ? accent.stroke : '#737373',
          strokeWidth: isActive ? 2.5 : 1.5,
          transition: 'stroke 160ms ease, stroke-width 160ms ease',
        }}
      />
      {isActive && !prefersReduced && (
        <g aria-hidden="true">
          <circle r={4.5} fill={accent.pulseBg}>
            <animateMotion dur="0.75s" repeatCount="indefinite" path={edgePath} />
          </circle>
          <circle r={3} fill="#ffffff" opacity={0.85}>
            <animateMotion
              dur="0.75s"
              begin="0.375s"
              repeatCount="indefinite"
              path={edgePath}
            />
          </circle>
        </g>
      )}
      {data?.showControls && data?.onDelete && (
        <EdgeLabelRenderer>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              data.onDelete?.(data.connectionId);
            }}
            aria-label="Remove connection"
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#e5e5e5] bg-white text-[#737373] opacity-75 shadow-xs transition-opacity hover:border-black hover:text-black hover:opacity-100"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const NODE_TYPES: NodeTypes = {
  businessNode: BusinessFlowNode,
};

const EDGE_TYPES: EdgeTypes = {
  smoothstep: SimulationFlowEdge,
};

function FlowCanvasInner({
  model,
  selectedId,
  errorComponentIds,
  playback,
  isPlaybackActive,
  juiceFrame = null,
  playbackSpeed = 1,
  isPlaybackPaused = false,
  onSelectComponent,
  onMoveComponent,
  onConnectComponents,
  onDeleteConnection,
  onConnectFeedback,
}: ModelFlowCanvasProps) {
  const { fitView } = useReactFlow();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragBaselineRef = useRef<BusinessModel | null>(null);
  const componentCountRef = useRef(model.components.length);

  // Re-fit smoothly when playback starts or components are added/removed
  useEffect(() => {
    if (isPlaybackActive) {
      fitView({ padding: 0.3, maxZoom: 0.92, duration: 160 });
    }
  }, [isPlaybackActive, fitView]);

  useEffect(() => {
    if (componentCountRef.current !== model.components.length) {
      componentCountRef.current = model.components.length;
      const t = window.setTimeout(() => {
        fitView({ padding: 0.3, maxZoom: 0.92, duration: 200 });
      }, 60);
      return () => window.clearTimeout(t);
    }
  }, [model.components.length, fitView]);

  const queueByComponent = useMemo(() => {
    const map = new Map<string, number>();
    if (juiceFrame) {
      for (const pulse of juiceFrame.nodePulses) {
        map.set(pulse.componentId, pulse.queueDepth);
      }
    }
    return map;
  }, [juiceFrame]);

  const { nodes, edges } = useMemo(() => {
    const graph = modelToFlowGraph(model, {
      selectedId,
      errorComponentIds,
      playback,
    });
    const rfNodes: RFBusinessNode[] = graph.nodes.map((n) => ({
      ...n,
      data: {
        ...n.data,
        queueDepth: isPlaybackActive ? queueByComponent.get(n.id) ?? 0 : 0,
      },
    }));
    const rfEdges: RFBusinessEdge[] = graph.edges.map((e) => ({
      ...e,
      data: {
        ...e.data,
        onDelete: onDeleteConnection,
        showControls: !isPlaybackActive,
      },
    }));
    return { nodes: rfNodes, edges: rfEdges };
  }, [model, selectedId, errorComponentIds, playback, onDeleteConnection, isPlaybackActive, queueByComponent]);

  const handleNodesChange: OnNodesChange<RFBusinessNode> = useCallback(
    (changes) => {
      const nextNodes = changes.applyTo(nodes);
      for (let i = 0; i < nextNodes.length; i++) {
        const next = nextNodes[i];
        const prev = nodes[i];
        if (!prev) continue;
        if (next.position.x !== prev.position.x || next.position.y !== prev.position.y) {
          const snapped = snapFlowPosition(next.position, FLOW_SNAP_GRID);
          onMoveComponent(next.id, snapped, { recordHistory: false });
        }
      }
    },
    [nodes, onMoveComponent]
  );

  const handleNodeDragStart: OnNodeDrag<RFBusinessNode> = useCallback(() => {
    dragBaselineRef.current = structuredClone(model);
  }, [model]);

  const handleNodeDragStop: OnNodeDrag<RFBusinessNode> = useCallback(
    (_event, node) => {
      const snapped = snapFlowPosition(node.position, FLOW_SNAP_GRID);
      const baseline = dragBaselineRef.current ?? undefined;
      dragBaselineRef.current = null;
      onMoveComponent(node.id, snapped, {
        recordHistory: true,
        historyBaseline: baseline,
      });
    },
    [onMoveComponent]
  );

  const handleConnect = useCallback(
    (params: RFConnection) => {
      const check = validateFlowConnection(model, {
        source: params.source,
        sourceHandle: params.sourceHandle,
        target: params.target,
        targetHandle: params.targetHandle,
      });
      if (!check.ok) {
        onConnectFeedback(check.reason);
        return;
      }
      onConnectComponents(check.connection);
      const srcName =
        model.components.find((c) => c.id === check.connection.sourceComponentId)?.name ?? 'source';
      const tgtName =
        model.components.find((c) => c.id === check.connection.targetComponentId)?.name ?? 'target';
      onConnectFeedback(`Connected "${srcName}" to "${tgtName}".`);
    },
    [model, onConnectComponents, onConnectFeedback]
  );

  return (
    <div
      ref={containerRef}
      data-testid="flow-canvas-container"
      className="relative h-[460px] w-full overflow-hidden rounded-[20px] border border-black/[0.06] bg-[#fafafa] lg:h-[510px]"
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={handleNodesChange}
        onNodeClick={(_event, node) => onSelectComponent(node.id)}
        onNodeDragStart={handleNodeDragStart}
        onNodeDragStop={handleNodeDragStop}
        onConnect={handleConnect}
        nodesDraggable={!isPlaybackActive}
        nodesConnectable={!isPlaybackActive}
        snapToGrid
        snapGrid={[FLOW_SNAP_GRID, FLOW_SNAP_GRID]}
        fitView
        fitViewOptions={{ padding: 0.3, maxZoom: 0.92 }}
        minZoom={0.4}
        maxZoom={1.5}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#d4d4d4" />
        <Controls
          showInteractive={false}
          className="!rounded-[10px] !border !border-[#e5e5e5] !bg-white !shadow-xs"
        />
        <MiniMap
          pannable
          zoomable
          style={{ width: 128, height: 80 }}
          nodeColor={(node) => {
            const d = node.data as FlowNodeData | undefined;
            if (d?.hasError || d?.playbackOutcome === 'violation') return '#dc2626';
            if (d?.isPlaybackActive) return '#0284c7';
            if (d?.isSelected) return '#171717';
            return '#d4d4d4';
          }}
          maskColor="rgba(250, 250, 250, 0.72)"
          className="hidden !rounded-[10px] !border !border-[#e5e5e5] !bg-white/95 lg:block"
        />
      </ReactFlow>

      <AnimeTokenOverlay
        containerRef={containerRef}
        juiceFrame={juiceFrame}
        speed={playbackSpeed}
        isPaused={isPlaybackPaused}
        isActive={isPlaybackActive}
      />

      <button
        type="button"
        onClick={() => fitView({ padding: 0.3, maxZoom: 0.92, duration: 220 })}
        className="absolute right-3 top-3 z-20 inline-flex h-9 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white/95 px-3 text-[12px] font-medium text-[#171717] shadow-xs hover:bg-[#f5f5f5] sm:h-8"
      >
        <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
        Fit view
      </button>
    </div>
  );
}

export function ModelFlowCanvas(props: ModelFlowCanvasProps) {
  return (
    <ReactFlowProvider>
      <FlowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
