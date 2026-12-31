import FilterDialog from './FilterDialog.jsx';
import { loadViews, MAX_VIEW_QUERY, toggleChoice } from './savedViews.mjs';
import { downloadBlob } from './download.mjs';
import { centerNodes } from './planning/selection.mjs';
import { MAX_TOPOLOGY_BYTES, parseTopologyFile, serializeTopologyFile } from './topologyFile.mjs';
import { PLANNING_SERVICES, planningServiceByKey } from './planning/services.mjs';
import { DEFAULT_PLANNING_ZOOM, hasPlanningWork, normalizePlanningDocument } from './planningDocument.mjs';
import { convertLiveTopologyToPlan, mergePlanningGraphs, topologyPlanName } from './planning/liveTopology.mjs';
import CanvasTools from './CanvasTools.jsx';
import { mermaidFlowchart } from './mermaid.mjs';
import { arrangeGraph } from './graphLayout.mjs';
import { createLayoutHistory, rememberLayout, stepLayout } from './layoutHistory.mjs';
import CommandPalette from './CommandPalette.jsx';
import KeyboardShortcuts from './KeyboardShortcuts.jsx';
import Popover from './Popover.jsx';
import Icon from './Icon.jsx';
import TopologyAnalysis from './TopologyAnalysis.jsx';
import ResourceDetails from './ResourceDetails.jsx';
import ResourceInventory from './ResourceInventory.jsx';
import { connectionCounts, inventoryResourceId, relationshipCsv, resourceInventoryCsv, resourceInventoryRows, visitResource } from './resourceInventory.mjs';
import { lazy, Suspense, startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildSnapshotComparison, formatSavedScanTime, savedScanComparisonIssue, savedScanPickerResults, updateSavedScanList } from './liveSnapshots.mjs';
import ScanHistory from './ScanHistory.jsx';
import SnapshotComparison from './SnapshotComparison.jsx';
import { graphRegions, liveNodeRegion, normaliseScanRegions, sameScanSource } from './liveRegions.mjs';
import styles from '../styles/Home.module.css';
import TopologyOverview from './TopologyOverview.jsx';
import { examples, sampleTopology } from './sampleTopology.mjs';
import { neighborhoodIds } from './topologyAnalysis.mjs';
import { topologyCard } from './topologyCard.mjs';
import { topologyPng } from './topologyPng.mjs';
import { canShowLiveEdgeLabel, getKeyboardZoomDirection, getLiveCanvasAutoPanDelta, getLiveEdgeDisplayLabel } from './liveCanvas.mjs';
import { filterLiveTopologyGraph, getLiveTopologyNodeType } from './liveTopologyFilter.mjs';
import usePlanningDocument from './usePlanningDocument';

const PlanningWorkspace = lazy(() => import('./PlanningWorkspace.jsx'));

const logo = import.meta.env.BASE_URL + 'assets/awsome.svg';
const SERVICE_MAP = {
  vpc: { heading: 'VPC', fallbackColor: '#8157e8' },
  subnet: { heading: 'Subnet', fallbackColor: '#0ca891' },
  ec2: { heading: 'EC2 Instance', fallbackColor: '#f28b25' },
  rds: { heading: 'RDS Instance', fallbackColor: '#387cf3' },
  sg: { heading: 'Security Group', fallbackColor: '#e95378' },
  igw: { heading: 'Internet Gateway', fallbackColor: '#2f855a' },
  nat: { heading: 'NAT Gateway', fallbackColor: '#0f9f9a' },
  route_table: { heading: 'Route Table', fallbackColor: '#475569' },
  vpc_endpoint: { heading: 'VPC Endpoint', fallbackColor: '#2563eb' },
  vpc_peering: { heading: 'VPC Peering Connection', fallbackColor: '#0284c7' },
  egress_only_igw: { heading: 'Egress-only Internet Gateway', fallbackColor: '#0f766e' },
  transit_gateway: { heading: 'Transit Gateway', fallbackColor: '#7c3aed' },
  transit_gateway_attachment: { heading: 'Transit Gateway Attachment', fallbackColor: '#a855f7' },
  transit_gateway_route_table: { heading: 'Transit Gateway Route Table', fallbackColor: '#6d28d9' },
  alb: { heading: 'Application Load Balancer', fallbackColor: '#5d63dc' },
  nlb: { heading: 'Network Load Balancer', fallbackColor: '#5b5fc7' },
  listener: { heading: 'Load Balancer Listener', fallbackColor: '#4f46e5' },
  listener_rule: { heading: 'Listener Rule', fallbackColor: '#6366f1' },
  target_group: { heading: 'Load Balancer Target Group', fallbackColor: '#7c3aed' },
  target_ec2: { heading: 'Registered EC2 Target', fallbackColor: '#ec7211' },
  target_ip: { heading: 'Registered IP Target', fallbackColor: '#0f766e' },
  target_lambda: { heading: 'Registered Lambda Target', fallbackColor: '#ff9900' },
  target_alb: { heading: 'Registered ALB Target', fallbackColor: '#8c4fff' }
};

const EDGE_TEXT_BY_RELATION = {
  'vpc->subnet': 'Subnet belongs to VPC',
  'vpc->sg': 'Security group belongs to VPC',
  'subnet->ec2': 'EC2 hosted in Subnet',
  'ec2->sg': 'Security Group attached to EC2',
  'subnet->rds': 'RDS associated with Subnet Group',
  'rds->sg': 'Security Group attached to RDS',
  'vpc->igw': 'Internet Gateway attached to VPC',
  'vpc->nat': 'NAT Gateway belongs to VPC',
  'subnet->nat': 'NAT Gateway placed in Subnet',
  'vpc->route_table': 'Route Table belongs to VPC',
  'route_table->subnet': 'Route Table applies to Subnet',
  'route_table->igw': 'Route sends traffic to Internet Gateway',
  'route_table->nat': 'Route sends traffic to NAT Gateway',
  'route_table->ec2': 'Route sends traffic to EC2 instance',
  'route_table->vpc_endpoint': 'Route sends traffic to VPC Endpoint',
  'route_table->vpc_peering': 'Route sends traffic to VPC Peering Connection',
  'route_table->egress_only_igw': 'Route sends IPv6 traffic to Egress-only Internet Gateway',
  'route_table->transit_gateway': 'Route sends traffic to Transit Gateway',
  'vpc->vpc_endpoint': 'VPC contains Endpoint',
  'vpc->vpc_peering': 'VPC requests Peering Connection',
  'vpc_peering->vpc': 'Peering Connection accepted by VPC',
  'vpc->egress_only_igw': 'Egress-only Internet Gateway attached to VPC',
  'transit_gateway->transit_gateway_attachment': 'Transit Gateway has Attachment',
  'transit_gateway_attachment->vpc': 'Attachment connects VPC',
  'transit_gateway->transit_gateway_route_table': 'Transit Gateway contains Route Table',
  'transit_gateway_route_table->transit_gateway_attachment': 'Transit Route sends traffic to Attachment',
  'vpc->alb': 'Application Load Balancer belongs to VPC',
  'vpc->nlb': 'Network Load Balancer belongs to VPC',
  'subnet->alb': 'Subnet serves Application Load Balancer',
  'subnet->nlb': 'Subnet serves Network Load Balancer',
  'alb->sg': 'Security Group attached to Application Load Balancer',
  'nlb->sg': 'Security Group attached to Network Load Balancer',
  'vpc->target_group': 'Load Balancer Target Group belongs to VPC',
  'alb->listener': 'Application Load Balancer has Listener',
  'nlb->listener': 'Network Load Balancer has Listener',
  'listener->listener_rule': 'Listener evaluates Rule',
  'listener_rule->target_group': 'Rule forwards to Target Group',
  'target_group->target_ec2': 'Target Group registers EC2 target',
  'target_group->target_ip': 'Target Group registers IP target',
  'target_group->target_lambda': 'Target Group registers Lambda target',
  'target_group->target_alb': 'Target Group registers Application Load Balancer target'
};

const LEGACY_EDGE_LABELS = new Set(['contains', 'belongs-to', 'hosts', 'secured-by']);

function shortenCanvasText(value, maxLength = 20) {
  const text = String(value || '');
  if (text.length <= maxLength) return text;
  if (/^[a-z][a-z0-9_-]*-[a-f0-9]{8,}$/i.test(text)) {
    return `${text.slice(0, maxLength - 6)}…${text.slice(-5)}`;
  }
  return `${text.slice(0, maxLength - 1)}…`;
}

function toDisplayNode(node, cards) {
  const nodeData = node && typeof node.data === 'object' ? node.data : {};
  const type = getLiveTopologyNodeType(nodeData);
  const rawId = inventoryResourceId(nodeData);
  const resourceName = (nodeData.label && String(nodeData.label)) || rawId || 'Unknown';
  return {
    ...node,
    data: {
      ...nodeData,
      type,
      icon: cards.get(type) || cards.get('unknown'),
      displayLabel: shortenCanvasText(resourceName, 16)
    }
  };
}

function toDisplayEdge(edge) {
  const edgeData = edge && typeof edge.data === 'object' ? edge.data : {};
  const relationKey = `${getLiveTopologyNodeType({ id: edgeData.source })}->${getLiveTopologyNodeType({ id: edgeData.target })}`;
  const relationLabel = EDGE_TEXT_BY_RELATION[relationKey];
  const fullLabel = LEGACY_EDGE_LABELS.has(edgeData.label)
    ? relationLabel || edgeData.label
    : edgeData.label || relationLabel || 'AWS relationship';
  return { ...edge, data: { ...edgeData, fullLabel, displayLabel: getLiveEdgeDisplayLabel(fullLabel), visibleLabel: '' } };
}

const describeEdge = edge => toDisplayEdge(edge).data.fullLabel;
const emptyHistory = { ids: [], index: -1 };

export default function App() {
  const [pins, setPins] = useState(() => new Set());
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [focus, setFocus] = useState(null);
  const [analysisSelection, setAnalysisSelection] = useState(null);
  const [resultScope, setResultScope] = useState(null);
  const zoomLabelRef = useRef(null);
  const [readyGraph, setReadyGraph] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [commandsOpen, setCommandsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const searchInput = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [showLabels, setShowLabels] = useState(false);
  const [layoutHistory, setLayoutHistory] = useState(createLayoutHistory);
  const { layout } = layoutHistory;
  const originalLayout = useRef(null);
  const topologyFileRef = useRef(null);
  const exportMenuRef = useRef(null);
  const inspectorRef = useRef(null);
  const [theme, setTheme] = useState(() => {
    try {
      return window.localStorage.getItem('awsome.theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [mode, setMode] = useState('live');
  const [profile, setProfile] = useState('default');
  const [region, setRegion] = useState('ap-southeast-2');
  const [additionalRegions, setAdditionalRegions] = useState([]);
  const [customRegion, setCustomRegion] = useState('');
  const [availableProfiles, setAvailableProfiles] = useState(['default']);
  const [availableRegions, setAvailableRegions] = useState([]);
  const [sourceHint, setSourceHint] = useState('');
  const [scanProgress, setScanProgress] = useState(null);
  const [savedScanPicker, setSavedScanPicker] = useState({ snapshots: [], query: '', selectedId: '' });
  const { snapshots, query: savedScanQuery } = savedScanPicker;
  const [historyOpen, setHistoryOpen] = useState(false);
  const [currentSnapshotId, setCurrentSnapshotId] = useState('');
  const [comparison, setComparison] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState(() => window.awsomeMigrationWarning || '');
  const [scanPhase, setScanPhase] = useState(null);
  const loading = scanPhase !== null;
  const canCancelScan = scanPhase === 'scanning';
  const finishingScan = scanPhase === 'finishing';
  const [topologyStats, setTopologyStats] = useState(null);
  const [topologyGraph, setTopologyGraph] = useState(null);
  const [topologyContext, setTopologyContext] = useState(null);
  const [snapshotStale, setSnapshotStale] = useState(false);
  const [topologyWarnings, setTopologyWarnings] = useState([]);
  const [resourceCounts, setResourceCounts] = useState({});
  const [savedViews, setSavedViews] = useState(() => loadViews());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [liveSearch, setLiveSearch] = useState('');
  const [selectedLiveTypes, setSelectedLiveTypes] = useState([]);
  const [selectedLiveRegions, setSelectedLiveRegions] = useState([]);
  const [unsupportedFilteredGraph, setUnsupportedFilteredGraph] = useState(null);
  const [liveView, setLiveView] = useState('canvas');
  const [retentionCount, setRetentionCount] = useState(20);
  const [snapshotAction, setSnapshotAction] = useState(null);
  const [inspectionHistory, setInspectionHistory] = useState(emptyHistory);
  const [selectedNode, setSelectedNode] = useState(null);
  const [selectedEdge, setSelectedEdge] = useState(null);
  const [hoveredResource, setHoveredResource] = useState(null);
  const [hoveredEdge, setHoveredEdge] = useState(null);
  const [inspectorWidth, setInspectorWidth] = useState(312);
  const [pendingPlanImport, setPendingPlanImport] = useState(null);
  const hasDesktop = Boolean(window.awsomeDesktop?.invoke);
  const pendingFit = useRef(false);
  const planning = usePlanningDocument(PLANNING_SERVICES);
  const cyContainerRef = useRef(null);
  const workspaceRef = useRef(null);
  const inspectorResizeRef = useRef(null);
  const cyInstanceRef = useRef(null);
  const renderedGraphRef = useRef(null);
  const filteredGraphRef = useRef(null);
  const liveDragAutoPanRef = useRef(null);
  const liveGraphFitFrameRef = useRef(null);
  const lastFitRef = useRef(null);
  const scanRequestRef = useRef(null);
  const snapshotActionRef = useRef(false);
  const snapshotListRequestRef = useRef(0);
  const regionPickerRef = useRef(null);
  const planImportDialogRef = useRef(null);
  const comparisonHeadingRef = useRef(null);
  const compareButtonRef = useRef(null);
  const scanRegions = useMemo(() => normaliseScanRegions(region, additionalRegions), [region, additionalRegions]);
  const sourceBusy = loading || Boolean(snapshotAction);
  const isFile = topologyContext?.origin === 'file';
  const isSample = topologyContext?.origin === 'sample' || topologyContext?.sample === true;
  const topologyTitle = topologyContext?.title || topologyContext?.profile || 'Live topology';
  const displayedScan = !isSample && !isFile && topologyContext && {
    ...topologyContext, id: currentSnapshotId, capturedAt: Date.parse(topologyContext.loadedAt), graph: topologyGraph
  };
  const { matches: visibleSnapshots, selected: selectedSavedScan } = useMemo(() => savedScanPickerResults(savedScanPicker), [savedScanPicker]);
  const comparisonIssue = savedScanComparisonIssue(selectedSavedScan, displayedScan);

  const refreshSnapshotList = useCallback(async (preferredId) => {
    const request = ++snapshotListRequestRef.current;
    const items = await window.awsomeDesktop.invoke('list_snapshots');
    if (request === snapshotListRequestRef.current && Array.isArray(items)) {
      setSavedScanPicker((picker) => updateSavedScanList(picker, items, preferredId));
    }
    return items;
  }, []);

  const runSnapshotAction = useCallback(async (name, action) => {
    if (scanRequestRef.current || snapshotActionRef.current) return;
    snapshotActionRef.current = true;
    setSnapshotAction(name);
    try {
      await action();
    } finally {
      snapshotActionRef.current = false;
      setSnapshotAction(null);
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem('awsome.theme', theme);
    } catch {
      // Theme persistence is best effort when browser storage is unavailable.
    }
  }, [theme]);

  useEffect(() => {
    if (mode !== 'live' || !workspaceRef.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry.contentRect.width || window.matchMedia('(max-width: 760px)').matches) return;
      const available = Math.max(220, Math.min(720, entry.contentRect.width - 292));
      setInspectorWidth((current) => Math.min(current, available));
    });
    observer.observe(workspaceRef.current);
    return () => observer.disconnect();
  }, [mode]);

  const stopLiveDragAutoPan = useCallback(() => {
    const state = liveDragAutoPanRef.current;
    if (state?.frameId != null) window.cancelAnimationFrame(state.frameId);
    liveDragAutoPanRef.current = null;
  }, []);

  const cancelLiveGraphFit = useCallback(() => {
    if (liveGraphFitFrameRef.current != null) {
      window.cancelAnimationFrame(liveGraphFitFrameRef.current);
      liveGraphFitFrameRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopLiveDragAutoPan();
      cancelLiveGraphFit();
      if (cyInstanceRef.current) cyInstanceRef.current.destroy();
    };
  }, [cancelLiveGraphFit, stopLiveDragAutoPan]);

  useEffect(() => {
    if (comparison?.manual) comparisonHeadingRef.current?.focus();
  }, [comparison]);

  useEffect(() => {
    const invoke = window.awsomeDesktop?.invoke;
    if (!invoke) return;
    invoke('list_profiles').then((names) => {
      if (Array.isArray(names) && names.length) setAvailableProfiles(names);
    }).catch(() => {});
    refreshSnapshotList().catch(() => {});
  }, [refreshSnapshotList]);

  useEffect(() => {
    const invoke = window.awsomeDesktop?.invoke;
    if (!invoke || !sourcesOpen) return;
    let cancelled = false;
    setAvailableRegions([]);
    setSourceHint('Checking enabled regions…');
    const timer = window.setTimeout(() => {
      invoke('list_regions', { profile }).then((names) => {
        if (cancelled) return;
        setAvailableRegions(Array.isArray(names) ? names : []);
        setSourceHint(names?.length ? `${names.length} enabled region${names.length === 1 ? '' : 's'} available` : 'Enter an AWS region');
      }).catch(() => {
        if (!cancelled) {
          setAvailableRegions([]);
          setSourceHint('Region lookup unavailable. You can still enter a region manually.');
        }
      });
    }, 350);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [profile, sourcesOpen]);

  const destroyGraph = useCallback(() => {
    stopLiveDragAutoPan();
    cancelLiveGraphFit();
    setHoveredEdge(null);
    setHoveredResource(null);
    renderedGraphRef.current = null;
    if (cyInstanceRef.current) {
      cyInstanceRef.current.destroy();
      cyInstanceRef.current = null;
    }
  }, [cancelLiveGraphFit, stopLiveDragAutoPan]);

  const applyZoomedFit = useCallback(() => {
    const cy = cyInstanceRef.current;
    if (!cy) return;
    cy.resize();
    const visible = cy.elements(':visible');
    if (!visible.length) return;
    const bounds = visible.boundingBox({
      includeEdges: true,
      includeLabels: true,
      includeOverlays: false
    });
    const width = cy.width();
    const height = cy.height();
    if (!width || !height || !bounds.w || !bounds.h) return;
    const padding = Math.min(24, width / 8, height / 8);
    const controls = Math.min(50, height / 5);
    const zoom = Math.min(1.5, (width - 2 * padding) / bounds.w, (height - controls - 2 * padding) / bounds.h);
    if (zoom > 0 && zoom < cy.minZoom()) cy.minZoom(zoom);
    cy.viewport({
      zoom,
      pan: {
        x: width / 2 - (bounds.x1 + bounds.x2) * zoom / 2,
        y: (height - controls) / 2 - (bounds.y1 + bounds.y2) * zoom / 2
      }
    });
    lastFitRef.current = { graph: filteredGraphRef.current, zoom: cy.zoom(), pan: { ...cy.pan() } };
  }, []);

  // Keep a fitted diagram visible when a panel opens or the window changes
  // size. Once the user pans, zooms or narrows the results, keep that view.
  useEffect(() => {
    if (mode !== 'live' || !cyContainerRef.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const cy = cyInstanceRef.current;
      if (!cy || cy.destroyed() || !entry.contentRect.width || !entry.contentRect.height) return;
      const fit = lastFitRef.current;
      if (fit?.graph === filteredGraphRef.current && fit.zoom === cy.zoom()
          && fit.pan.x === cy.pan().x && fit.pan.y === cy.pan().y) applyZoomedFit();
      else cy.resize();
    });
    observer.observe(cyContainerRef.current);
    return () => observer.disconnect();
  }, [mode, applyZoomedFit]);

  const adjustLiveZoom = useCallback((factor) => {
    const cy = cyInstanceRef.current;
    if (!cy) return false;
    const bounds = cyContainerRef.current?.getBoundingClientRect();
    const level = Math.max(cy.minZoom(), Math.min(cy.maxZoom(), cy.zoom() * factor));
    cy.zoom({ level, renderedPosition: { x: (bounds?.width || 0) / 2, y: (bounds?.height || 0) / 2 } });
    return true;
  }, []);

  const inspectLiveNode = useCallback((node, historyIndex) => {
    setInspectionHistory(current => historyIndex == null ? visitResource(current, node.id) : { ...current, index: historyIndex });
    setCollapsed(false);
    setComparison(null);
    setSelectedEdge(null);
    setSelectedNode({
      ...node,
      type: getLiveTopologyNodeType(node),
      resourceId: inventoryResourceId(node),
      region: liveNodeRegion(node),
      details: node.details && typeof node.details === 'object' ? node.details : {}
    });
  }, []);

  const renderGraph = useCallback(async (graph, isCurrent, sample, attempt = 0) => {
    if (!isCurrent()) return;
    if (!cyContainerRef.current) throw new Error('Graph container not available');
    const { clientWidth: width, clientHeight: height } = cyContainerRef.current;
    if (width === 0 || height === 0) {
      if (attempt >= 20) throw new Error('Graph canvas did not become visible');
      await new Promise((resolve) => setTimeout(resolve, 100));
      return renderGraph(graph, isCurrent, sample, attempt + 1);
    }
    const cytoscape = (await import('cytoscape')).default;
    if (!isCurrent()) return;
    const darkGraph = theme === 'dark';
    const graphColors = darkGraph
      ? {
          nodeBackground: '#22283c',
          nodeText: '#edf5ff',
          nodeBorder: '#414b68',
          edge: '#7784ae',
          edgeText: '#c5d7e8',
          edgeTextBackground: '#102033',
          edgeTextBorder: '#27435d'
        }
      : {
          nodeBackground: '#ffffff',
          nodeText: '#1b223c',
          nodeBorder: '#d3daea',
          edge: '#96a4c5',
          edgeText: '#53657a',
          edgeTextBackground: '#ffffff',
          edgeTextBorder: '#e2e8f0'
        };
    const previous = renderedGraphRef.current?.graph === graph && cyInstanceRef.current;
    const viewport = previous && { zoom: previous.zoom(), pan: { ...previous.pan() } };
    const cards = new Map(Object.entries(SERVICE_MAP).map(([type, service]) =>
      [type, topologyCard(type, service, darkGraph)]));
    cards.set('unknown', topologyCard('unknown', { heading: 'AWS Resource', fallbackColor: '#64748b' }, darkGraph));
    const nodes = Array.isArray(graph?.nodes) ? graph.nodes.map(node => toDisplayNode(node, cards)) : [];
    const edges = Array.isArray(graph?.edges) ? graph.edges.map(toDisplayEdge) : [];
    if (previous) {
      for (const element of [...nodes, ...edges]) {
        const existing = previous.getElementById(element.data.id);
        if (existing.isNode()) element.position = { ...existing.position() };
        element.selected = existing.selected();
      }
    }
    destroyGraph();
    const cy = cytoscape({
      container: cyContainerRef.current,
      pixelRatio: Math.min(2, Math.max(window.devicePixelRatio, width * height < 2100000 && nodes.length < 600 ? 2 : 1)),
      elements: { nodes, edges },
      style: [
        { selector: 'node', style: {
          shape: 'round-rectangle', width: 224, height: 76, 'corner-radius': 13,
          'background-color': graphColors.nodeBackground, 'background-image': 'data(icon)',
          'background-width': 224, 'background-height': 76, 'background-repeat': 'no-repeat',
          label: 'data(displayLabel)', color: graphColors.nodeText,
          'font-family': '"Inter Variable", Inter, sans-serif', 'font-size': 16, 'font-weight': 700,
          'text-halign': 'right', 'text-justification': 'left', 'text-valign': 'center',
          'text-margin-x': -153, 'text-margin-y': -10, 'text-wrap': 'ellipsis', 'text-max-width': 142,
          'border-color': graphColors.nodeBorder, 'border-width': 1.4, 'overlay-opacity': 0
        } },
        { selector: 'node.pinned', style: { 'border-color': darkGraph ? '#a5a0ff' : '#8c89fa', 'border-width': 2, 'border-style': 'dashed' } },
        { selector: 'node.hovered', style: { 'border-color': '#7775f0', 'border-width': 2.4 } },
        { selector: 'node.connected-node', style: { 'border-color': '#6964e2' } },
        { selector: 'node:selected', style: { 'border-color': darkGraph ? '#aca6ff' : '#5854e8', 'border-width': 2.6 } },
        { selector: 'edge', style: {
          width: 2, 'line-color': graphColors.edge, 'target-arrow-color': graphColors.edge,
          'target-arrow-shape': 'triangle', 'arrow-scale': 1.2, 'control-point-step-size': 36,
          'curve-style': sample ? 'round-taxi' : 'bezier', 'taxi-direction': 'vertical',
          'taxi-turn': '50%', 'taxi-radius': 20, label: 'data(visibleLabel)', color: graphColors.edgeText,
          'font-family': '"Inter Variable", Inter, sans-serif', 'font-size': 13, 'font-weight': 600,
          'text-margin-y': -10, 'text-background-color': graphColors.edgeTextBackground,
          'text-background-opacity': 0.92, 'text-background-padding': 3, 'text-border-color': graphColors.edgeTextBorder,
          'text-border-width': 0.5, 'text-border-opacity': 0.9, 'overlay-opacity': 0
        } },
        { selector: 'edge.horizontal', style: { 'curve-style': 'round-taxi', 'taxi-direction': 'horizontal' } },
        { selector: 'edge.vertical', style: { 'curve-style': 'round-taxi', 'taxi-direction': 'vertical' } },
        { selector: 'edge.grid', style: { 'curve-style': 'bezier' } },
        { selector: 'edge.no-caption', style: { label: '' } },
        { selector: 'edge.connected-hover, edge:selected', style: { width: 2.8, 'line-color': '#7775f0', 'target-arrow-color': '#7775f0' } }
      ],
      layout: previous || nodes.every(node => node.position) ? { name: 'preset', fit: false } : {
        name: 'breadthfirst', directed: true, animate: false, fit: false, spacingFactor: 1.2,
        // Breadthfirst uses the larger node dimension for both axes. Cards
        // are wide, so bring rows closer while leaving room for edge labels.
        transform: (_, { x, y }) => ({ x, y: y * 0.62 })
      },
      minZoom: 0.3,
      maxZoom: 6,
      userZoomingEnabled: true,
      panningEnabled: true,
      userPanningEnabled: true
    });
    cyInstanceRef.current = cy;
    if (!previous) {
      originalLayout.current = new Map(cy.nodes().map(node => [node.id(), { ...node.position() }]));
    }
    // Wheel zoom fires continuously. Update only the readout, not all inventory rows.
    cy.on('zoom', () => {
      if (zoomLabelRef.current) zoomLabelRef.current.textContent = Math.round(cy.zoom() * 100) + '%';
    });
    const visibleIds = new Set((filteredGraphRef.current?.nodes || []).map((node) => node.data.id));
    const visibleEdgeIds = new Set((filteredGraphRef.current?.edges || []).map((edge) => edge.data.id));
    cy.batch(() => {
      cy.nodes().forEach((node) => { if (!visibleIds.has(node.id())) node.hide(); });
      cy.edges().forEach((edge) => { if (!visibleEdgeIds.has(edge.id())) edge.hide(); });
    });
    const labelContext = document.createElement('canvas').getContext('2d');
    if (labelContext) labelContext.font = '600 13px "Inter Variable", Inter, sans-serif';
    const updateVisibleEdgeLabels = (candidateEdges = cy.edges()) => {
      cy.batch(() => candidateEdges.forEach((edge) => {
        const source = edge.sourceEndpoint();
        const target = edge.targetEndpoint();
        if (!source || !target) return;
        const distance = Math.hypot(target.x - source.x, target.y - source.y);
        const caption = edge.data('displayLabel');
        const width = labelContext?.measureText(caption).width ?? caption.length * 7;
        const verticalGap = Math.abs(target.y - source.y);
        const visibleLabel = (verticalGap > 64 || canShowLiveEdgeLabel(distance, width)) ? caption : '';
        if (edge.data('visibleLabel') !== visibleLabel) edge.data('visibleLabel', visibleLabel);
      }));
    };
    updateVisibleEdgeLabels();
    cy.on('position', 'node', (event) => updateVisibleEdgeLabels(event.target.connectedEdges()));
    if (viewport) {
      if (viewport.zoom < cy.minZoom()) cy.minZoom(viewport.zoom);
      cy.viewport(viewport);
    } else {
      applyZoomedFit();
      liveGraphFitFrameRef.current = window.requestAnimationFrame(() => {
        liveGraphFitFrameRef.current = null;
        if (cyInstanceRef.current === cy && !cy.destroyed()) applyZoomedFit();
      });
    }
    const liveCanvasElement = cyContainerRef.current;
    const stopLiveCanvasPanning = () => liveCanvasElement?.classList.remove(styles.cyPanning);

    cy.on('mousedown', (event) => {
      if (event.target === cy) liveCanvasElement?.classList.add(styles.cyPanning);
    });
    cy.on('mouseup tapend', stopLiveCanvasPanning);
    window.addEventListener('pointerup', stopLiveCanvasPanning, true);
    cy.one('destroy', () => {
      stopLiveCanvasPanning();
      window.removeEventListener('pointerup', stopLiveCanvasPanning, true);
    });

    const beginLiveDragAutoPan = (event) => {
      stopLiveDragAutoPan();
      const state = {
        cy,
        pointer: event.renderedPosition || event.target.renderedPosition(),
        frameId: null,
        lastFrameTime: null
      };
      liveDragAutoPanRef.current = state;

      const tick = (frameTime) => {
        if (liveDragAutoPanRef.current !== state || cy.destroyed()) return;
        const container = cyContainerRef.current;
        if (!container) {
          stopLiveDragAutoPan();
          return;
        }

        const velocity = getLiveCanvasAutoPanDelta(state.pointer, {
          width: container.clientWidth,
          height: container.clientHeight
        });
        const elapsedSeconds = state.lastFrameTime == null
          ? 1 / 60
          : Math.min(0.05, Math.max(0, (frameTime - state.lastFrameTime) / 1000));
        state.lastFrameTime = frameTime;
        const delta = {
          x: velocity.x * elapsedSeconds,
          y: velocity.y * elapsedSeconds
        };
        if (delta.x !== 0 || delta.y !== 0) {
          const zoom = cy.zoom();
          const grabbedNodes = cy.nodes(':grabbed');
          cy.panBy(delta);
          grabbedNodes.forEach((node) => {
            const position = node.position();
            node.position({
              x: position.x - delta.x / zoom,
              y: position.y - delta.y / zoom
            });
          });
        }
        state.frameId = window.requestAnimationFrame(tick);
      };

      state.frameId = window.requestAnimationFrame(tick);
    };

    // A single pointer gesture can drag multiple selected nodes. Cytoscape
    // fires one grabon/freeon pair and a grab event for every affected node.
    let dragOrigins;
    cy.on('grabon', 'node', event => {
      dragOrigins = new Map();
      beginLiveDragAutoPan(event);
    });
    cy.on('grab', 'node', ({ target }) => {
      dragOrigins?.set(target.id(), { ...target.position() });
    });
    cy.on('drag', 'node', (event) => {
      const state = liveDragAutoPanRef.current;
      if (state?.cy === cy && event.renderedPosition) state.pointer = event.renderedPosition;
    });
    cy.on('freeon', 'node', () => {
      stopLiveDragAutoPan();
      const before = dragOrigins;
      dragOrigins = null;
      if (!before?.size || cy.destroyed()) return;
      const after = new Map();
      for (const id of before.keys()) after.set(id, { ...cy.getElementById(id).position() });
      setLayoutHistory(history => rememberLayout(history, before, after));
    });
    cy.on('mouseover', 'node', (event) => {
      const node = event.target;
      cy.elements('.connected-hover').removeClass('connected-hover');
      cy.elements('.connected-node').removeClass('connected-node');
      if (!sample) setHoveredResource({ name: node.data('label'), resourceId: inventoryResourceId(node.data()) });
      node.addClass('hovered');
      node.connectedEdges().addClass('connected-hover');
      node.connectedEdges().connectedNodes().addClass('connected-node');
    });
    cy.on('mouseout', 'node', (event) => {
      setHoveredResource(null);
      event.target.removeClass('hovered');
      cy.elements('.connected-hover').removeClass('connected-hover');
      cy.elements('.connected-node').removeClass('connected-node');
    });
    cy.on('mouseover', 'edge', (event) => {
      event.target.addClass('connected-hover');
      setHoveredEdge({ id: event.target.id(), label: event.target.data('fullLabel') });
    });
    cy.on('mouseout', 'edge', (event) => {
      event.target.removeClass('connected-hover');
      setHoveredEdge((current) => current?.id === event.target.id() ? null : current);
    });
    cy.on('tap', 'node', (event) => inspectLiveNode(event.target.data()));
    cy.on('tap', 'edge', (event) => {
      const edge = event.target;
      setCollapsed(false);
      setComparison(null);
      setSelectedNode(null);
      setSelectedEdge({
        id: edge.id(),
        sourceId: edge.source().id(),
        targetId: edge.target().id(),
        label: edge.data('fullLabel'),
        source: edge.source().data('label') || inventoryResourceId(edge.source().data()),
        target: edge.target().data('label') || inventoryResourceId(edge.target().data())
      });
    });
    cy.on('tap', (event) => {
      if (event.target === cy) {
        setSelectedNode(null);
        setSelectedEdge(null);
      }
    });
    setReadyGraph(graph);
    renderedGraphRef.current = { graph, theme, container: cyContainerRef.current };
  }, [applyZoomedFit, destroyGraph, inspectLiveNode, stopLiveDragAutoPan, theme]);

  useEffect(() => {
    const cy = cyInstanceRef.current;
    if (!readyGraph || !cy || cy.destroyed()) return;
    cy.batch(() => {
      cy.edges().toggleClass('no-caption', !showLabels);
      cy.edges().removeClass('horizontal vertical grid');
      if (layout !== 'reset') cy.edges().addClass(layout);
    });
  }, [readyGraph, layout, showLabels]);

  useEffect(() => {
    const cy = cyInstanceRef.current;
    if (!readyGraph || !cy || cy.destroyed()) return;
    cy.batch(() => cy.nodes().forEach(node => { node.toggleClass('pinned', pins.has(node.id())); }));
  }, [readyGraph, pins]);

  function arrangeTopology(nextLayout) {
    const cy = cyInstanceRef.current;
    if (!cy || cy.destroyed() || readyGraph !== topologyGraph) return;
    let positions = originalLayout.current;
    if (nextLayout !== 'reset') {
      const nodes = topologyGraph.nodes.map(({ data }) => ({ id: data.id, width: 224, height: 76 }));
      const arranged = arrangeGraph(nodes, topologyGraph.edges.map(edge => edge.data), nextLayout);
      positions = new Map(arranged.map(node => [node.id, { x: node.x + 112, y: node.y + 38 }]));
    }
    const before = new Map(cy.nodes().map(node => [node.id(), { ...node.position() }]));
    cy.nodes().positions(node => positions.get(node.id()));
    setLayoutHistory(history => rememberLayout(history, before, positions, nextLayout));
    window.requestAnimationFrame(applyZoomedFit);
  }

  const restoreLayout = useCallback(redo => {
    const cy = cyInstanceRef.current;
    if (!cy || cy.destroyed() || readyGraph !== topologyGraph || liveDragAutoPanRef.current) return;
    const next = stepLayout(layoutHistory, redo);
    if (!next) return;
    cy.batch(() => {
      for (const [id, position] of next.positions) cy.getElementById(id).position(position);
    });
    setLayoutHistory(next.history);
    if (next.fit) window.requestAnimationFrame(applyZoomedFit);
  }, [layoutHistory, topologyGraph, readyGraph, applyZoomedFit]);

  const focusIds = useMemo(() => focus && neighborhoodIds(topologyGraph, focus.id, focus.hops), [focus, topologyGraph]);
  const includedIds = pinnedOnly ? pins : focusIds || resultScope?.ids;
  const counts = useMemo(() => topologyGraph && connectionCounts(topologyGraph), [topologyGraph]);
  const topologyRegions = useMemo(() => graphRegions(topologyGraph, topologyContext?.region), [topologyGraph, topologyContext]);
  const defaultRegion = topologyRegions.length === 1 ? topologyRegions[0] : '';
  const regionCounts = useMemo(() => {
    const totals = new Map();
    for (const { data } of topologyGraph?.nodes || []) {
      const region = liveNodeRegion(data, defaultRegion);
      totals.set(region, (totals.get(region) || 0) + 1);
    }
    return totals;
  }, [topologyGraph, defaultRegion]);
  const filteredTopologyGraph = useMemo(
    () => filterLiveTopologyGraph(topologyGraph, { query: liveSearch, selectedTypes: selectedLiveTypes, selectedRegions: selectedLiveRegions, includedIds, services: SERVICE_MAP, counts, defaultRegion, edgeIds: resultScope?.edgeIds }),
    [liveSearch, selectedLiveTypes, selectedLiveRegions, topologyGraph, includedIds, resultScope, counts, defaultRegion]
  );
  filteredGraphRef.current = filteredTopologyGraph;
  const hasLiveFilters = Boolean(includedIds || liveSearch.trim() || selectedLiveTypes.length || selectedLiveRegions.length);
  const analysisActive = liveView === 'analysis' && Boolean(topologyGraph);
  const inventoryActive = liveView === 'inventory' && Boolean(topologyGraph);
  const inventoryRows = useMemo(
    () => resourceInventoryRows(filteredTopologyGraph.nodes, topologyContext, SERVICE_MAP),
    [filteredTopologyGraph, topologyContext]
  );

  const followHistory = direction => {
    const index = inspectionHistory.index + direction;
    const id = inspectionHistory.ids[index];
    const resource = topologyGraph.nodes.find(node => node.data.id === id);
    if (!resource) return;
    inspectLiveNode(resource.data, index);
    const cy = cyInstanceRef.current;
    const node = cy?.getElementById(id);
    if (!node?.length) return;
    cy.elements(':selected').unselect();
    node.select();
    if (node.visible()) cy.stop().center(node);
  };

  const inspectInventoryResource = ({ graphId, id, region }) => {
    const resource = filteredTopologyGraph.nodes.find(({ data }) => data.id === graphId);
    if (!resource) return;
    inspectLiveNode({ ...resource.data, resourceId: id, region });
    const cy = cyInstanceRef.current;
    const node = cy?.getElementById(graphId);
    if (node?.length) {
      cy.elements(':selected').unselect();
      node.select();
      cy.stop().center(node);
    }
  };

  useEffect(() => {
    if (mode !== 'live' || !topologyGraph) return undefined;
    const rendered = renderedGraphRef.current;
    if (rendered?.graph === topologyGraph && rendered.theme === theme && rendered.container === cyContainerRef.current && !cyInstanceRef.current?.destroyed()) {
      const frame = window.requestAnimationFrame(() => cyInstanceRef.current?.resize());
      return () => window.cancelAnimationFrame(frame);
    }
    let cancelled = false;
    setReadyGraph(null);
    const renderTimer = window.setTimeout(() => {
      renderGraph(topologyGraph, () => !cancelled, isSample).catch((error) => {
        if (!cancelled) setError(`Could not draw topology: ${error?.message || error}`);
      });
    }, 0);
    return () => { cancelled = true; window.clearTimeout(renderTimer); };
  }, [mode, renderGraph, theme, topologyGraph, isSample]);

  useEffect(() => {
    const cy = cyInstanceRef.current;
    if (!cy || cy.destroyed()) return;
    setHoveredResource(null);
    setHoveredEdge(null);
    cy.elements('.hovered, .connected-node, .connected-hover').removeClass('hovered connected-node connected-hover');
    const nodeIds = new Set(filteredTopologyGraph.nodes.map((node) => node.data.id));
    const edgeIds = new Set(filteredTopologyGraph.edges.map((edge) => edge.data.id));
    cy.batch(() => {
      cy.nodes().forEach((node) => nodeIds.has(node.id()) ? node.show() : node.hide());
      cy.edges().forEach((edge) => edgeIds.has(edge.id()) ? edge.show() : edge.hide());
    });
  }, [filteredTopologyGraph]);

  // Ordinary text/type filters keep the user's viewport. Changing scope fits
  // the new neighborhood or shortlist, including when returning to all nodes.
  const previousScope = useRef(null);
  useEffect(() => {
    if (previousScope.current !== includedIds) {
      previousScope.current = includedIds;
      if (mode === 'live' && topologyGraph) applyZoomedFit();
    }
  }, [includedIds, mode, topologyGraph, applyZoomedFit]);

  useEffect(() => {
    if (inspectorRef.current) inspectorRef.current.scrollTop = 0;
  }, [selectedNode?.id, selectedEdge?.id, comparison]);

  const focusFirstResult = useCallback(() => {
    const cy = cyInstanceRef.current;
    const firstId = filteredGraphRef.current?.nodes?.[0]?.data?.id;
    const node = firstId && cy?.getElementById(firstId);
    if (!node?.length) return;
    cy.animate({ center: { eles: node } }, { duration: 220 });
  }, []);

  useEffect(() => {
    const handleShortcut = (event) => {
      if (mode !== 'live' || liveView !== 'canvas' || document.querySelector('dialog[open]') || event.defaultPrevented || event.isComposing) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select'))) return;
      if ((event.ctrlKey || event.metaKey) && !event.altKey && ['z', 'y'].includes(event.key.toLowerCase())) {
        event.preventDefault();
        restoreLayout(event.shiftKey || event.key.toLowerCase() === 'y');
        return;
      }
      const direction = getKeyboardZoomDirection(event);
      if (direction > 0 && adjustLiveZoom(1.18)) event.preventDefault();
      if (direction < 0 && adjustLiveZoom(1 / 1.18)) event.preventDefault();
      if (event.key === '0' && cyInstanceRef.current) {
        event.preventDefault();
        applyZoomedFit();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [adjustLiveZoom, applyZoomedFit, liveView, mode, restoreLayout]);

  const showTopology = useCallback((graph, context, snapshotId = '') => {
    setTopologyGraph(graph);
    setAnalysisSelection(null);
    setInspectionHistory(emptyHistory);
    setSourcesOpen(false);
    setCollapsed(false);
    setExpanded(false);
    setShowLabels(context.showLabels ?? (context.origin !== 'sample'));
    setLayoutHistory(createLayoutHistory(context.layout));
    setPins(new Set(context.pins || []));
    setPinnedOnly(false);
    setFocus(null);
    setResultScope(null);
    const warnings = Array.isArray(graph?.warnings)
      ? graph.warnings.filter((warning) => typeof warning === 'string' && warning.trim())
      : [];
    setTopologyWarnings(warnings);
    setTopologyContext(context);
    setSnapshotStale(false);
    setCurrentSnapshotId(snapshotId);
    setSelectedNode(null);
    setSelectedEdge(null);
    setLiveSearch('');
    setSelectedLiveTypes([]);
    setSelectedLiveRegions([]);
    setUnsupportedFilteredGraph(null);
    const nodes = Array.isArray(graph?.nodes) ? graph.nodes.length : 0;
    const edges = Array.isArray(graph?.edges) ? graph.edges.length : 0;
    const counts = (Array.isArray(graph?.nodes) ? graph.nodes : []).reduce((result, node) => {
      const type = getLiveTopologyNodeType(node);
      if (type) result[type] = (result[type] || 0) + 1;
      return result;
    }, {});
    setTopologyStats({ nodes, edges });
    setResourceCounts(counts);
    return { nodes, edges, warnings };
  }, []);

  const openTopologyFile = event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    runSnapshotAction('import', async () => {
      try {
        if (file.size > MAX_TOPOLOGY_BYTES) throw new Error('Choose a topology file up to 32 MB.');
        const { graph, context } = parseTopologyFile(await file.text());
        showTopology(graph, context);
        goToView('canvas');
        setComparison(null);
        setStatus('');
        setError(current => current === window.awsomeMigrationWarning ? current : '');
      } catch (err) {
        setError(`Could not open topology. ${err.message}`);
      }
    });
  };

  const openSample = useCallback((id) => {
    const { graph, context } = sampleTopology(id);
    showTopology(graph, context);
    setLiveView('canvas');
    setComparison(null);
    setStatus('');
    setError(current => current === window.awsomeMigrationWarning ? current : '');
  }, [showTopology]);

  useEffect(() => {
    openSample();
  }, [openSample]);

  const fetchTopology = useCallback(async () => {
    if (scanRequestRef.current || snapshotActionRef.current) return;
    const invoke = window.awsomeDesktop?.invoke;
    if (!invoke) {
      setError('Open the awsome desktop app to scan AWS.');
      return;
    }
    if (!scanRegions.length) {
      setError('Choose at least one AWS region before scanning.');
      return;
    }
    if (regionPickerRef.current) regionPickerRef.current.open = false;
    setError('');
    setScanPhase('scanning');
    setSelectedNode(null);
    setSelectedEdge(null);
    setComparison(null);
    setStatus('Scanning AWS…');
    const requestId = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    const request = { id: requestId, fetching: true, cancelling: false };
    scanRequestRef.current = request;
    let progressTimer;
    try {
      progressTimer = window.setInterval(() => {
        invoke('get_scan_progress').then((progress) => {
          if (request.fetching && scanRequestRef.current === request && progress?.requestId === requestId) setScanProgress(progress);
        }).catch(() => {});
      }, 300);
      const scanProfile = profile.trim() || 'default';
      const graph = await invoke('fetch_topology', { profile: scanProfile, regions: scanRegions, requestId });
      request.fetching = false;
      window.clearInterval(progressTimer);
      setScanPhase('finishing');
      setStatus('Saving topology on this device…');
      const context = { profile: scanProfile, region: scanRegions.join(', '), regions: scanRegions, loadedAt: new Date().toISOString(), origin: 'aws' };
      const { nodes, edges, warnings } = showTopology(graph, context);
      let earlierScans = snapshots;
      try {
        const items = await invoke('list_snapshots');
        if (Array.isArray(items)) earlierScans = items;
      } catch { /* Use the list already shown in the picker. */ }
      const previous = earlierScans.find((item) => sameScanSource(item.profile, graphRegions(null, item.region), context.profile, scanRegions));
      let saved;
      try {
        saved = await invoke('save_snapshot', { profile: context.profile, region: context.region, graph });
      } catch (saveError) {
        setStatus(`Topology loaded, but could not save snapshot: ${saveError?.message || saveError}`);
        return;
      }
      const capturedAt = Number(saved.capturedAt);
      setTopologyContext({ ...context, loadedAt: new Date(capturedAt).toISOString() });
      setCurrentSnapshotId(saved.id);
      const followUpErrors = [];
      try { await refreshSnapshotList(saved.id); } catch (err) {
        followUpErrors.push(`Could not refresh the saved scans list: ${err?.message || err}`);
      }
      if (previous) {
        try {
          const baseline = await invoke('load_snapshot', { id: previous.id });
          const current = { ...saved, graph, capturedAt };
          const issue = savedScanComparisonIssue(baseline, current);
          if (issue) throw new Error(issue);
          setLiveView(view => view === 'analysis' ? 'canvas' : view);
          setCollapsed(false);
          setComparison(buildSnapshotComparison(baseline, current));
        } catch (err) {
          followUpErrors.push(`Could not compare with the previous scan: ${err?.message || err}`);
        }
      }
      if (followUpErrors.length) setError(`The topology was saved. ${followUpErrors.join(' ')}`);
      setStatus(warnings.length
        ? `Topology loaded with ${warnings.length} warning${warnings.length === 1 ? '' : 's'}: ${nodes} resources, ${edges} connection${edges === 1 ? '' : 's'}.`
        : `Topology loaded successfully: ${nodes} resources, ${edges} connection${edges === 1 ? '' : 's'}.`);
    } catch (err) {
      const message = err?.message || String(err);
      if (message === 'Scan cancelled') {
        setStatus(topologyGraph ? 'Scan cancelled. Previous topology remains visible.' : 'Scan cancelled.');
      } else {
        setSnapshotStale(Boolean(topologyGraph) && !isSample);
        setError(`Failed to load topology: ${message}`);
        setStatus(isSample ? 'The offline sample remains visible.' : topologyGraph
          ? 'Failed to load topology. The previous snapshot remains visible.'
          : 'Failed to load topology. Review error details above.');
      }
    } finally {
      window.clearInterval(progressTimer);
      scanRequestRef.current = null;
      setScanProgress(null);
      setScanPhase(null);
    }
  }, [profile, refreshSnapshotList, scanRegions, showTopology, snapshots, topologyGraph, isSample]);

  const cancelTopologyScan = useCallback(async () => {
    const request = scanRequestRef.current;
    if (!request?.fetching || request.cancelling) return;
    request.cancelling = true;
    setScanPhase('cancelling');
    setStatus('Cancelling scan…');
    try {
      if (await window.awsomeDesktop.invoke('cancel_scan', { requestId: request.id })) return;
    } catch { /* The companion may have stopped while handling the request. */ }
    if (scanRequestRef.current === request && request.fetching) {
      request.cancelling = false;
      setScanPhase('scanning');
      setStatus('Cancellation was not confirmed. You can try again.');
    }
  }, []);

  const openSavedSnapshot = useCallback(async (candidate = selectedSavedScan) => {
    if (!candidate || candidate.id === currentSnapshotId) return;
    setError('');
    setStatus('Opening saved scan…');
    try {
      const saved = await window.awsomeDesktop.invoke('load_snapshot', { id: candidate.id });
      const regions = graphRegions(saved.graph, saved.region);
      const context = { profile: saved.profile, region: regions.join(', '), regions, loadedAt: new Date(Number(saved.capturedAt)).toISOString(), origin: 'saved' };
      const { nodes, edges } = showTopology(saved.graph, context, saved.id);
      setComparison(null);
      setStatus(`Opened saved scan: ${nodes} resource${nodes === 1 ? '' : 's'}, ${edges} connection${edges === 1 ? '' : 's'}.`);
    } catch (err) {
      setStatus('');
      setError(`Could not open saved scan: ${err?.message || err}`);
    }
  }, [currentSnapshotId, selectedSavedScan, showTopology]);

  const compareSavedSnapshot = async (candidate = selectedSavedScan) => {
    if (!candidate || savedScanComparisonIssue(candidate, displayedScan)) return;
    setError('');
    try {
      const selected = await window.awsomeDesktop.invoke('load_snapshot', { id: candidate.id });
      const issue = savedScanComparisonIssue(selected, displayedScan);
      if (issue) throw new Error(issue);
      setLiveView(view => view === 'analysis' ? 'canvas' : view);
      setCollapsed(false);
      setComparison({ ...buildSnapshotComparison(selected, displayedScan), manual: true });
    } catch (err) { setError(`Could not compare scans: ${err?.message || err}`); }
  };

  const applySnapshotRemoval = useCallback(async (removedIds, message) => {
    const ids = new Set(removedIds);
    setSavedScanPicker((picker) => updateSavedScanList(picker, picker.snapshots.filter((item) => !ids.has(item.id))));
    setCurrentSnapshotId((id) => ids.has(id) ? '' : id);
    setComparison(null);
    setError('');
    setStatus(message);
    try {
      await refreshSnapshotList();
    } catch (err) {
      setError(`${message} Could not refresh the saved scans list: ${err?.message || err}`);
    }
  }, [refreshSnapshotList]);

  const deleteSavedSnapshot = useCallback(async () => {
    if (!selectedSavedScan) return;
    const { id, profile, region, capturedAt } = selectedSavedScan;
    const message = `Delete this saved scan from this device?\n\n${profile} / ${region}\n${formatSavedScanTime(capturedAt)}\nScan ID: ${id}\n\nThis cannot be undone.`;
    if (!window.confirm(message)) return;
    try {
      await window.awsomeDesktop.invoke('delete_snapshot', { id });
      await applySnapshotRemoval([id], 'Saved snapshot deleted.');
    } catch (err) { setError(`Could not delete snapshot: ${err?.message || err}`); }
  }, [applySnapshotRemoval, selectedSavedScan]);

  const pruneSavedSnapshots = useCallback(async () => {
    setError('');
    try {
      const invoke = window.awsomeDesktop.invoke;
      const expected = await invoke('preview_prune_snapshots', { keepPerSource: retentionCount });
      if (!expected.length) {
        setStatus('No older saved scans need cleanup.');
        return;
      }
      const candidates = expected.map((item) => `${item.profile} / ${item.region} · ${new Date(Number(item.capturedAt)).toLocaleString()} · ${item.id}`).join('\n');
      const message = `Keep the newest ${retentionCount} scans per profile and region set?\n\nDelete these ${expected.length} saved scans from this device:\n${candidates}\n\nThis cannot be undone.`;
      if (!window.confirm(message)) return;
      const removed = await invoke('prune_snapshots', { keepPerSource: retentionCount, expected });
      await applySnapshotRemoval(expected.map((item) => item.id), `Removed ${removed} older saved scan${removed === 1 ? '' : 's'}.`);
    } catch (err) { setError(`Could not clean up scans: ${err?.message || err}`); }
  }, [applySnapshotRemoval, retentionCount]);

  const switchMode = useCallback((nextMode) => {
    if (nextMode === mode) return;
    setExpanded(false);
    startTransition(() => setMode(nextMode));
  }, [mode]);

  const applyLivePlan = useCallback((graph, resetViewport, name) => {
    let valid;
    try {
      valid = normalizePlanningDocument({ ...planning.planningDocument, ...graph }, PLANNING_SERVICES);
    } catch (error) {
      setError(`Could not import this topology into Planning: ${error.message}`);
      return;
    }
    if (name) planning.renameDocument(name);
    planning.setNodes(valid.nodes);
    planning.setEdges(valid.edges);
    pendingFit.current = resetViewport;
    if (resetViewport) {
      planning.setCanvasZoom(DEFAULT_PLANNING_ZOOM);
      planning.setCanvasPan({ x: 0, y: 0 });
    }
    switchMode('planning');
  }, [planning, switchMode]);

  const openTopologyInPlanning = useCallback((scope, pathGraph) => {
    const graph = scope === 'full' ? topologyGraph : scope === 'filtered' ? filteredTopologyGraph : pathGraph;
    if (!graph?.nodes.length || !topologyContext) return;
    const importedPlan = convertLiveTopologyToPlan(graph, topologyContext);
    if (!importedPlan.nodes.length) {
      if (scope === 'filtered') setUnsupportedFilteredGraph(graph);
      else setError('This scan has no resources that can be imported into the planner.');
      return;
    }
    setUnsupportedFilteredGraph(null);
    const order = new Map(graph.nodes.map(({ data }, index) => [data.id, index]));
    const ordered = [...importedPlan.nodes].sort((a, b) => order.get(a.liveNodeId) - order.get(b.liveNodeId));
    const arranged = arrangeGraph(ordered, importedPlan.edges, 'horizontal', 3000);
    if (arranged) importedPlan.nodes = centerNodes(arranged);
    const current = planning.planningDocument;
    const saved = planning.lastSavedAt || planning.librarySummaries.some((summary) => summary.id === current.id);
    const suggestedName = topologyPlanName(topologyContext, scope, [
      current.name, ...planning.librarySummaries.map(item => item.name)
    ]);
    if (saved || hasPlanningWork(current)) {
      setPendingPlanImport({
        graph: importedPlan,
        name: suggestedName,
        destination: current.name,
        scope,
        warnAboutHiddenResources: scope === 'full' && hasLiveFilters
      });
      return;
    }
    applyLivePlan(importedPlan, true, suggestedName);
  }, [planning, applyLivePlan, filteredTopologyGraph, hasLiveFilters, topologyContext, topologyGraph]);

  const finishPlanImport = useCallback((choice) => {
    if (!pendingPlanImport) return;
    planImportDialogRef.current?.close();
    setPendingPlanImport(null);
    const { graph, name } = pendingPlanImport;
    if (choice === 'replace') applyLivePlan(graph, true);
    if (choice === 'append') {
      applyLivePlan(mergePlanningGraphs(planning.planningDocument, graph), false);
    }
    if (choice === 'new') {
      try {
        planning.createArchitectureFromGraph(graph, name);
        pendingFit.current = true;
        setError('');
        switchMode('planning');
      } catch (error) {
        setError(`Could not create an architecture from this topology: ${error.message}`);
      }
    }
  }, [pendingPlanImport, planning, applyLivePlan, switchMode]);

  useEffect(() => {
    const dialog = planImportDialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, [pendingPlanImport]);

  const selectedService = selectedNode ? SERVICE_MAP[selectedNode.type] || { heading: 'AWS Resource', fallbackColor: '#6b8fca' } : null;

  const selectedNodeHidden = selectedNode && !filteredTopologyGraph.nodes.some((node) => node.data.id === selectedNode.id);
  const selectedEdgeHidden = selectedEdge && !filteredTopologyGraph.edges.some((edge) => edge.data.id === selectedEdge.id);
  const toggleAdditionalRegion = (name) => {
    setAdditionalRegions((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name]);
  };
  const addCustomRegion = () => {
    const name = customRegion.trim().toLowerCase();
    if (name && name !== region.trim().toLowerCase() && !additionalRegions.includes(name)) setAdditionalRegions((current) => [...current, name]);
    setCustomRegion('');
  };
  const toggleLiveResourceType = (type) => {
    setSelectedLiveTypes(current => toggleChoice(current, type));
  };
  const download = (blob, filename) => {
    downloadBlob(blob, filename);
    if (exportMenuRef.current) exportMenuRef.current.open = false;
  };

  const exportImage = async () => {
    setExporting(true);
    try {
      const blob = await topologyPng(cyInstanceRef.current, { dark: theme === 'dark', sample: isSample, filtered: hasLiveFilters || topologyContext.filtered });
      download(blob, isSample ? 'awsome-sample-topology.png' : 'awsome-topology.png');
    } catch (err) {
      setError(`Could not export PNG: ${err.message}`);
    } finally {
      setExporting(false);
    }
  };

  const exportTopologyFile = () => {
    try {
      const json = serializeTopologyFile(filteredTopologyGraph, topologyContext, {
        position: id => ({ ...cyInstanceRef.current.getElementById(id).position() }),
        pins, layout, showLabels, filtered: hasLiveFilters
      });
      download(new Blob([json], { type: 'application/json' }),
        hasLiveFilters || topologyContext.filtered ? 'awsome-filtered-topology.json' : 'awsome-topology.json');
    } catch (err) {
      setError(`Could not export topology. ${err.message}`);
    }
  };

  const exportMermaid = () => {
    const partial = hasLiveFilters || topologyContext.filtered || topologyWarnings.length > 0;
    const nodes = inventoryRows.map(row => ({
      id: row.graphId, name: row.name,
      type: topologyRegions.length > 1 && row.region ? row.type + ' · ' + row.region : row.type
    }));
    const edges = filteredTopologyGraph.edges.map(edge => ({
      source: edge.data.source, target: edge.data.target, label: describeEdge(edge)
    }));
    const chart = mermaidFlowchart(nodes, edges, { vertical: layout !== 'horizontal', sample: isSample, partial });
    download(new Blob([chart], { type: 'text/plain;charset=utf-8' }),
      partial ? 'awsome-partial-topology.mmd' : 'awsome-topology.mmd');
  };

  const exportVisibleResources = () => {
    const blob = new Blob(['\uFEFF', resourceInventoryCsv(inventoryRows)], { type: 'text/csv;charset=utf-8' });
    download(blob, 'awsome-resource-inventory.csv');
  };

  const exportRelationships = () => {
    const csv = relationshipCsv(inventoryRows, filteredTopologyGraph.edges, describeEdge);
    download(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), 'awsome-connections.csv');
  };

  const clearLiveFilters = () => {
    setLiveSearch('');
    setSelectedLiveTypes([]);
    setSelectedLiveRegions([]);
    setFocus(null);
    setResultScope(null);
    setPinnedOnly(false);
  };

  function applyFilters(filters, fromSaved = false) {
    if (fromSaved) {
      clearLiveFilters();
      closeSelection();
      if (mode !== 'live' || analysisActive) goToView('canvas');
    }
    setLiveSearch(filters.query);
    setSelectedLiveTypes(filters.selectedTypes);
    setSelectedLiveRegions(filters.selectedRegions);
    setFiltersOpen(false);
    window.requestAnimationFrame(applyZoomedFit);
  }

  const analyze = (view, start = selectedNode?.id, end) => {
    const exampleEnd = topologyContext?.example === 'regional' ? 4 : topologyGraph.nodes.length - 1;
    setAnalysisSelection({
      view,
      start: start || (isSample ? topologyGraph.nodes[0]?.data.id || '' : ''),
      end: end || (!start && isSample && view === 'path' ? topologyGraph.nodes[exampleEnd]?.data.id || '' : '')
    });
    goToView('analysis');
  };

  const showResult = (name, ids, edges) => {
    clearLiveFilters();
    closeSelection();
    setComparison(null);
    setResultScope({ name, ids: new Set(ids), edgeIds: edges && new Set(edges.map(edge => edge.data.id)) });
    setLiveView('canvas');
  };

  const togglePin = (id) => {
    const next = new Set(pins);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPins(next);
  };

  const focusResource = (resource, hops) => {
    clearLiveFilters();
    setFocus({ id: resource.id, name: resource.label || resource.resourceId, hops });
    setLiveView('canvas');
  };

  const revealPin = (data) => {
    if (!filteredTopologyGraph.nodes.some(node => node.data.id === data.id)) clearLiveFilters();
    setLiveView('canvas');
    inspectLiveNode(data);
    const cy = cyInstanceRef.current;
    if (cy) {
      cy.elements(':selected').unselect();
      const node = cy.getElementById(data.id);
      node.select();
      window.requestAnimationFrame(() => {
        if (!cy.destroyed()) cy.stop().center(node);
      });
    }
  };

  const closeSelection = () => {
    setSelectedEdge(null);
    setSelectedNode(null);
    cyInstanceRef.current?.elements(':selected').unselect();
  };

  const maxInspectorWidth = () => Math.max(220, Math.min(720, (workspaceRef.current?.clientWidth || 1012) - 292));
  const beginInspectorResize = (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    inspectorResizeRef.current = { pointerId: event.pointerId, handle: event.currentTarget, startX: event.clientX, startWidth: inspectorWidth, maxWidth: maxInspectorWidth(), width: inspectorWidth, frame: null };
  };
  const moveInspectorResize = (event) => {
    const resize = inspectorResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    resize.width = Math.max(220, Math.min(resize.maxWidth, resize.startWidth + resize.startX - event.clientX));
    if (resize.frame == null) {
      resize.frame = window.requestAnimationFrame(() => {
        workspaceRef.current?.style.setProperty('--inspector-width', `${resize.width}px`);
        resize.handle.setAttribute('aria-valuenow', String(Math.round(resize.width)));
        resize.frame = null;
      });
    }
  };
  const endInspectorResize = (event) => {
    const resize = inspectorResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    if (resize.frame != null) window.cancelAnimationFrame(resize.frame);
    workspaceRef.current?.style.setProperty('--inspector-width', `${resize.width}px`);
    resize.handle.setAttribute('aria-valuenow', String(Math.round(resize.width)));
    inspectorResizeRef.current = null;
    setInspectorWidth(resize.width);
  };
  const resizeInspectorByKeyboard = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    setInspectorWidth((current) => Math.max(220, Math.min(maxInspectorWidth(), current + (event.key === 'ArrowLeft' ? 20 : -20))));
  };

  const toggleTheme = () => setTheme(current => current === 'dark' ? 'light' : 'dark');
  const goToView = view => {
    setExpanded(false);
    setMode('live');
    setLiveView(view);
  };

  useEffect(() => {
    function shortcut(event) {
      if (event.defaultPrevented || event.isComposing || document.querySelector('dialog[open]')) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandsOpen(true);
        return;
      }
      if (mode === 'live' && (event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'o') {
        event.preventDefault();
        if (!sourceBusy) topologyFileRef.current?.click();
        return;
      }
      if (mode === 'live' && !sourceBusy && liveView !== 'analysis' && (event.metaKey || event.ctrlKey)
        && event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setFiltersOpen(true);
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input,textarea,select,[contenteditable]')) return;
      if (event.key === '?') {
        event.preventDefault();
        setShortcutsOpen(true);
        return;
      }
      if (mode !== 'live') return;
      if (event.key === '/' && searchInput.current) {
        event.preventDefault();
        searchInput.current.select();
      }
      if (event.key === 'Escape' && !document.querySelector('details[open]')) {
        if (expanded) { setExpanded(false); return; }
        setSelectedNode(null);
        setSelectedEdge(null);
        cyInstanceRef.current?.elements(':selected').unselect();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [mode, expanded, liveView, sourceBusy]);

  const actions = commandsOpen && [
    { title: 'Open topology canvas', icon: 'network', run: () => goToView('canvas') },
    ...(mode === 'live' && !sourceBusy ? [{ title: 'Open topology JSON', icon: 'upload', shortcut: 'Ctrl O',
      run: () => topologyFileRef.current?.click() }] : []),
    { title: 'Browse resource inventory', icon: 'list', run: () => goToView('inventory') },
    { title: 'Analyze topology', icon: 'route', run: () => analyze('path') },
    { title: 'Connection groups', icon: 'network', run: () => analyze('groups') },
    { title: 'Compare resources', icon: 'compare', run: () => analyze('compare') },
    { title: 'Simulate removal', icon: 'layers', run: () => analyze('removal') },
    { title: 'Review plan coverage', icon: 'chart', run: () => analyze('plan') },
    { title: 'Open architecture planner', icon: 'grid', run: () => switchMode('planning') },
    ...(hasDesktop && !sourceBusy && snapshots.length ? [{ title: 'Scan history', icon: 'history', run: () => setHistoryOpen(true) }] : []),
    ...(hasDesktop && !sourceBusy ? [{ title: 'AWS profiles and saved scans', icon: 'cloud', run: () => {
      goToView('canvas');
      setSourcesOpen(true);
    } }] : []),
    ...(mode === 'live' && !analysisActive ? [
      ...(!sourceBusy ? [{ title: 'Filters and saved views', icon: 'filter', shortcut: 'Ctrl Shift F', run: () => setFiltersOpen(true) }] : []),
      { title: 'Find a resource', icon: 'search', shortcut: '/', run: () => searchInput.current?.select() },
      ...(liveView === 'canvas' ? [{ title: 'Fit topology to view', icon: 'fit', shortcut: '0', run: applyZoomedFit }] : []),
      ...(hasLiveFilters ? [{ title: 'Clear filters', icon: 'filter', run: clearLiveFilters }] : [])
    ] : []),
    { title: 'Keyboard shortcuts', icon: 'help', shortcut: '?', run: () => setShortcutsOpen(true) },
    { title: theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme', icon: theme === 'light' ? 'moon' : 'sun', run: toggleTheme }
  ].map(action => ({ ...action, group: 'Quick actions' })).concat(
    sourceBusy ? [] : savedViews.views.map(view => ({
      group: 'Saved views', title: view.name, icon: 'bookmark', detail: view.query,
      run: () => applyFilters(view, true)
    })),
    planning.librarySummaries.map(item => ({
      group: 'Architectures', title: item.name, detail: `${item.nodeCount} services`, icon: 'layers',
      run: () => { planning.openArchitecture(item.id); switchMode('planning'); }
    })),
    sourceBusy ? [] : examples.map(example => ({
      group: 'Sample topologies', title: example.title, icon: example.icon,
      run: () => { openSample(example.id); switchMode('live'); }
    }))
  );

  return <main className={styles.appShell} data-theme={theme}>
    <section className={styles.mainView}>
      {historyOpen && snapshots.length > 0 && <ScanHistory snapshots={snapshots} displayed={displayedScan}
        onClose={() => setHistoryOpen(false)}
        onOpen={candidate => {
          setHistoryOpen(false);
          goToView('canvas');
          runSnapshotAction('open', () => openSavedSnapshot(candidate));
        }}
        onCompare={candidate => {
          setHistoryOpen(false);
          goToView('canvas');
          runSnapshotAction('compare', () => compareSavedSnapshot(candidate));
        }}/>}
      {filtersOpen && topologyGraph && <FilterDialog
        initial={{ query: liveSearch, selectedTypes: selectedLiveTypes, selectedRegions: selectedLiveRegions }}
        graph={topologyGraph} regions={topologyRegions} services={SERVICE_MAP} counts={counts} resourceCounts={resourceCounts}
        includedIds={includedIds} edgeIds={resultScope?.edgeIds} saved={savedViews}
        onSave={views => setSavedViews({ views })} onApply={applyFilters} onClose={() => setFiltersOpen(false)}/>}
      {shortcutsOpen && <KeyboardShortcuts onClose={() => setShortcutsOpen(false)}/>}
      {commandsOpen && <CommandPalette actions={actions} graph={topologyGraph} context={topologyContext} services={SERVICE_MAP}
        onResource={data => { setMode('live'); revealPin(data); }} onClose={() => setCommandsOpen(false)}/>}
      <header className={styles.topbar}>
        <div className={styles.brandLockup}><span className={styles.brandMark}><img src={logo} alt="" aria-hidden="true" draggable="false" /></span><div><span className={styles.brandName}>awsome</span></div></div>
        <nav className={styles.modeSwitch} aria-label="Workspace mode"><button type="button" className={mode === 'live' ? styles.modeActive : ''} aria-pressed={mode === 'live'} onClick={() => switchMode('live')}><Icon name="network" size={15} />Topology</button><button type="button" className={mode === 'planning' ? styles.modeActive : ''} aria-pressed={mode === 'planning'} onClick={() => switchMode('planning')}><Icon name="grid" size={14} />Planner</button></nav>
        <div className={styles.topbarMeta}>
          <button type="button" className={styles.quickFind} onClick={() => setCommandsOpen(true)} aria-label="Quick actions Ctrl K" aria-keyshortcuts="Control+k Meta+k" title="Quick actions (Ctrl+K)">
            <Icon name="search" size={17}/> <span>Quick actions</span> <kbd>Ctrl K</kbd>
          </button>
          {mode === 'live' && <span className={styles.connectionState}>
            {hasDesktop ? <><i />{loading ? 'Scanning' : 'Scanner ready'}</> : <><Icon name="cloud" />Offline mode</>}
          </span>}
          <button type="button" className={styles.themeToggle} aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)"
            aria-haspopup="dialog" aria-keyshortcuts="?" onClick={() => setShortcutsOpen(true)}>
            <Icon name="help" size={18}/>
          </button>
          <button type="button" className={styles.themeToggle} aria-pressed={theme === 'dark'} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggleTheme}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} /></button>
        </div>
      </header>
      {mode === 'planning' && <div className={styles.modeStage}>
        <Suspense fallback={<p role="status">Opening planner…</p>}>
          <PlanningWorkspace planning={planning} pendingFit={pendingFit} />
        </Suspense>
      </div>}
      <input ref={topologyFileRef} type="file" hidden accept=".json,application/json" aria-label="Open topology file" onChange={openTopologyFile} />
      <div className={styles.modeStage} hidden={mode !== 'live'}>
      <div className={styles.workspaceHeading}>
        <div className={styles.topologyTitle}>
          <h1>
            <Popover label={`Choose topology, ${topologyTitle}`} disabled={sourceBusy} className={styles.sourceTrigger}
              trigger={<>{topologyTitle} <Icon name="chevronDown" size={19}/></>}>
              {close => <>
                <strong>Sample topologies</strong>
                {examples.map(item => <button type="button" key={item.id} aria-pressed={item.id === topologyContext?.example}
                  onClick={() => { close(); openSample(item.id); }}>
                  <Icon name={item.icon} size={19}/><div>{item.title}<small>{item.description}</small></div>
                  {item.id === topologyContext?.example && <Icon name="check"/>}
                </button>)}
                <hr/>
                <button type="button" onClick={() => { close(); topologyFileRef.current?.click(); }}>
                  <Icon name="upload" size={19}/> Open topology JSON
                </button>
                {hasDesktop && <><button type="button" onClick={() => { close(); setSourcesOpen(true); }}>
                  <Icon name="cloud" size={19}/> AWS profiles and saved scans
                </button></>}
              </>}
            </Popover>
          </h1>
          {topologyContext && <>
            <span className={styles.sourceBadge}>{isFile ? (isSample ? 'Sample file' : 'Topology file') : isSample ? 'Sample' : topologyContext.origin === 'saved' ? 'Saved scan' : 'AWS scan'}</span>
            <span><Icon name="globe" size={15} />{topologyRegions.length > 1 ? topologyRegions.length + ' regions' : topologyContext.region}</span>
            {!isSample && <span>{new Date(topologyContext.loadedAt).toLocaleString()}</span>}
          </>}
        </div>
        <div className={styles.actionsGroup}>
          {hasDesktop && snapshots.length > 0 && <button className={styles.secondaryBtn} type="button" aria-haspopup="dialog"
            aria-label="Scan history" title="Scan history" disabled={sourceBusy} onClick={() => setHistoryOpen(true)}>
            <Icon name="history"/>History
          </button>}
          {hasDesktop && topologyGraph && <button className={styles.secondaryBtn} type="button"
            onClick={() => setSourcesOpen(open => !open)} aria-expanded={sourcesOpen} disabled={sourceBusy}>
            <Icon name="cloud" />Scan sources <Icon name="chevronDown" size={14} />
          </button>}
          {topologyGraph && !analysisActive && <details className={styles.exportMenu} ref={exportMenuRef}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary').focus();
              }
            }}
            onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }}>
            <summary className={styles.secondaryBtn}><Icon name="download" />Export<Icon name="chevronDown" size={14} /></summary>
            <div>
              <button type="button" disabled={sourceBusy || readyGraph !== topologyGraph || !inventoryRows.length || exporting} onClick={exportImage}>
                <Icon name="image" />{exporting ? 'Preparing PNG…' : hasLiveFilters ? 'Export filtered PNG' : 'Export PNG'}
              </button>
              <button type="button" disabled={sourceBusy || readyGraph !== topologyGraph || !inventoryRows.length} onClick={exportTopologyFile}>
                <Icon name="network" />{hasLiveFilters || topologyContext.filtered ? 'Filtered topology JSON' : 'Topology JSON'}
              </button>
              <button type="button" disabled={sourceBusy || !inventoryRows.length} onClick={exportMermaid}>
                <Icon name="code" />{hasLiveFilters || topologyContext.filtered ? 'Filtered Mermaid' : 'Export Mermaid'}
              </button>
              <button type="button" onClick={exportVisibleResources} disabled={sourceBusy || !inventoryRows.length}>
                <Icon name="list" />{hasLiveFilters ? 'Export filtered CSV' : 'Export CSV'}
              </button>
              <button type="button" onClick={exportRelationships} disabled={sourceBusy || !filteredTopologyGraph.edges.length}>
                <Icon name="link"/>{hasLiveFilters ? 'Filtered connections CSV' : 'Connections CSV'}
              </button>
            </div>
          </details>}
          {topologyStats?.nodes > 0 && <>
            {hasLiveFilters && !analysisActive && <button className={styles.primaryBtn} type="button"
              disabled={sourceBusy || !inventoryRows.length} onClick={() => openTopologyInPlanning('filtered')}>
              <Icon name="grid" />Plan from filtered results
            </button>}
            <button className={hasLiveFilters && !analysisActive ? styles.secondaryBtn : styles.primaryBtn} type="button"
              disabled={sourceBusy} onClick={() => openTopologyInPlanning('full')}>
              <Icon name="grid" />{isFile ? 'Plan from file' : 'Plan from full scan'}
            </button>
          </>}
        </div>
      </div>
      <div className={styles.sourcePanel} hidden={!hasDesktop || (topologyGraph && !sourcesOpen)}>
        <div className={styles.toolbarCard} role="group" aria-label="Scan source">
          <div className={styles.fieldGroup}><label htmlFor="aws-profile">AWS profile</label><input id="aws-profile" list="aws-profile-options" value={profile} onChange={(event) => setProfile(event.target.value)} disabled={sourceBusy} placeholder="default" autoComplete="off" /><datalist id="aws-profile-options">{availableProfiles.map((name) => <option key={name} value={name} />)}</datalist></div>
          <div className={styles.fieldGroup}><label htmlFor="aws-region">Primary region</label><input id="aws-region" list="aws-region-options" value={region} onChange={(event) => { const next = event.target.value; setRegion(next); setAdditionalRegions((current) => current.filter((name) => name !== next.trim().toLowerCase())); }} disabled={sourceBusy} autoComplete="off" /><datalist id="aws-region-options">{availableRegions.map((name) => <option key={name} value={name} />)}</datalist></div>
          <div className={styles.regionPicker}><details ref={regionPickerRef}><summary>More regions{additionalRegions.length ? ` (${additionalRegions.length})` : ''}</summary><div className={styles.regionOptions}><strong>Scan additional regions</strong><p>Select enabled regions or enter another region code.</p><div className={styles.regionOptionList}>{availableRegions.filter((name) => name !== region.trim()).map((name) => <label key={name}><input type="checkbox" checked={additionalRegions.includes(name)} disabled={sourceBusy} onChange={() => toggleAdditionalRegion(name)} />{name}</label>)}</div><div className={styles.regionCustomInput}><input value={customRegion} onChange={(event) => setCustomRegion(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addCustomRegion(); } }} disabled={sourceBusy} placeholder="Region code" aria-label="Additional region code" /><button type="button" disabled={sourceBusy || !customRegion.trim()} onClick={addCustomRegion}>Add</button></div>{additionalRegions.length ? <div className={styles.regionSelections}>{additionalRegions.map((name) => <button key={name} type="button" disabled={sourceBusy} onClick={() => toggleAdditionalRegion(name)} aria-label={`Remove ${name} from scan`}>{name} ×</button>)}</div> : null}</div></details></div>
          <div className={styles.snapshotSourceHint}>{scanRegions.length ? `${scanRegions.length} selected region${scanRegions.length === 1 ? '' : 's'}` : 'Enter a region to scan.'}{sourceHint ? ` · ${sourceHint}` : ''}</div>
          <div className={styles.actionsGroup}>
            {canCancelScan ? <button className={styles.secondaryBtn} type="button" onClick={cancelTopologyScan}><Icon name="close" size={15} /> Cancel scan</button> : null}
            <button className={styles.primaryBtn} type="button" disabled={sourceBusy || !scanRegions.length} onClick={fetchTopology}>{loading ? <><span className={styles.buttonSpinner} /> {finishingScan ? 'Saving scan…' : scanPhase === 'cancelling' ? 'Cancelling scan…' : 'Scanning AWS…'}</> : <><Icon name="network" size={15} /> Scan AWS</>}</button>
          </div>
        </div>
        <details className={styles.scanHistory}>
          <summary><Icon name="layers" size={15} /> Saved scans <span>{snapshots.length}</span><Icon name="chevronDown" size={14} /></summary>
          <div className={styles.snapshotBar} role="group" aria-label="Saved scans">
            <div className={styles.snapshotSearch}>
              <input type="search" aria-label="Search saved scans" aria-controls="saved-snapshot" placeholder="Search by profile, region, or date" value={savedScanQuery}
                disabled={sourceBusy || (!snapshots.length && !savedScanQuery)} onChange={(event) => {
                  const query = event.target.value;
                  setSavedScanPicker((picker) => ({ ...picker, query }));
                }} />
              <span role="status">{savedScanQuery.trim() && snapshots.length ? `${visibleSnapshots.length} of ${snapshots.length} scans` : ''}</span>
            </div>
            <label htmlFor="saved-snapshot">Saved scans</label>
            <select id="saved-snapshot" value={selectedSavedScan?.id ?? ''} disabled={sourceBusy || !visibleSnapshots.length}
              onChange={(event) => {
                const selectedId = event.target.value;
                setSavedScanPicker((picker) => ({ ...picker, selectedId }));
              }}
              aria-describedby={comparisonIssue ? 'saved-scan-comparison-hint' : undefined}>
              {!selectedSavedScan ? <option value="" disabled>{!snapshots.length ? 'No saved scans' : visibleSnapshots.length ? 'Choose a saved scan' : 'No matching scans'}</option> : null}
              {visibleSnapshots.map((item) => <option key={item.id} value={item.id}>{item.id === currentSnapshotId ? 'Viewing · ' : ''}{item.profile} / {item.region} · {formatSavedScanTime(item.capturedAt)} · {item.nodes} resource{item.nodes === 1 ? '' : 's'}</option>)}
            </select>
            <button className={styles.secondaryBtn} type="button" disabled={sourceBusy || !selectedSavedScan || selectedSavedScan.id === currentSnapshotId} onClick={() => runSnapshotAction('open', openSavedSnapshot)}>Open saved scan</button>
            <button className={styles.secondaryBtn} type="button" ref={compareButtonRef} disabled={sourceBusy || !selectedSavedScan || Boolean(comparisonIssue)} onClick={() => runSnapshotAction('compare', compareSavedSnapshot)}>Compare with canvas</button>
            <button className={styles.secondaryBtn} type="button" disabled={sourceBusy || !selectedSavedScan} onClick={() => runSnapshotAction('delete', deleteSavedSnapshot)} aria-label="Delete selected saved scan"><Icon name="trash" size={15} /></button>
            <details className={styles.retentionMenu}><summary>Storage</summary><div><strong>{snapshots.length} saved scans · {(snapshots.reduce((sum, item) => sum + (item.bytes || 0), 0) / 1024 / 1024).toFixed(1)} MB</strong><label>Keep newest per source<select value={retentionCount} disabled={sourceBusy} onChange={(event) => setRetentionCount(Number(event.target.value))}><option value={5}>5</option><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option></select></label><button className={styles.secondaryBtn} type="button" disabled={sourceBusy || !snapshots.length} onClick={() => runSnapshotAction('prune', pruneSavedSnapshots)}>{snapshotAction === 'prune' ? 'Checking saved scans…' : 'Review cleanup'}</button></div></details>
            <div className={styles.comparisonHint} id="saved-scan-comparison-hint" role="status">{comparisonIssue}</div>
          </div>
        </details>
      </div>
      {error ? <div className={styles.errorBanner} role="alert"><Icon name="info" size={17} /><p>{error}</p><button type="button" aria-label="Dismiss error" onClick={() => setError('')}><Icon name="close"/></button></div> : null}
      {!analysisActive && unsupportedFilteredGraph === filteredTopologyGraph ? (
        <div className={styles.errorBanner} role="alert"><Icon name="info" size={17} /><p>None of the resources matching the current filters can be imported into the planner.</p></div>
      ) : null}
      {snapshotStale && !loading && topologyContext ? <div className={styles.warningBanner} role="status"><Icon name="info" size={17} /><div><strong>Showing a previous snapshot</strong><p>The latest load failed. This graph still shows {topologyContext.profile} in {topologyContext.region} from {new Date(topologyContext.loadedAt).toLocaleString()}.</p></div></div> : null}
      {topologyContext?.filtered ? <section className={styles.warningBanner} role="status">
        <Icon name="info" size={17}/><div><strong>Filtered topology file</strong>
        <p>This file contains the resources and connections visible at export. It cannot confirm whether other resources exist.</p></div>
      </section> : topologyWarnings.length ? <section className={styles.warningBanner} role="status" aria-live="polite" aria-label="Incomplete AWS inventory warnings"><Icon name="info" size={17} /><div><strong>{snapshotStale ? 'Previous snapshot had incomplete inventory' : 'Topology loaded with incomplete inventory'}</strong><p>Some AWS resources could not be read. The displayed topology includes all successfully discovered resources.</p><ul>{topologyWarnings.map((warning, index) => <li key={`${warning}-${index}`}>{warning}</li>)}</ul></div></section> : null}
      {!analysisActive && topologyRegions.length > 1 && <div className={styles.regionFilterBar} role="group" aria-label="Filter topology by region">
        <span>Regions</span>
        <button type="button" aria-pressed={!selectedLiveRegions.length} onClick={() => setSelectedLiveRegions([])}>All</button>
        {topologyRegions.map(name => <button type="button" key={name} aria-pressed={selectedLiveRegions.includes(name)}
          onClick={() => setSelectedLiveRegions(current => toggleChoice(current, name))}>{name} · {regionCounts.get(name) || 0}</button>)}
      </div>}
      <div className={styles.status} role="status">
        {status ? <><span className={`${styles.statusDot} ${loading ? styles.statusDotLoading : ''}`} />{status}</> : null}
      </div>
      <div ref={workspaceRef} className={`${styles.workspace} ${expanded && liveView === 'canvas' ? styles.expanded : ''} ${!topologyGraph || analysisActive || collapsed ? styles.workspaceEmpty : ''}`} style={{ '--inspector-width': `${inspectorWidth}px` }}>
        <section className={styles.graphPanel} aria-label={analysisActive ? 'Analyze scan' : inventoryActive ? 'AWS resource inventory' : 'AWS topology graph'}>
          {topologyGraph && <div className={styles.canvasTools}>
            <div className={styles.viewSwitch} role="group" aria-label="Topology view">
              <button type="button" aria-pressed={liveView === 'canvas'} onClick={() => setLiveView('canvas')}><Icon name="network" />Canvas</button>
              <button type="button" aria-pressed={inventoryActive} onClick={() => goToView('inventory')}><Icon name="list" />Inventory</button>
              <button type="button" aria-pressed={analysisActive} onClick={() => analysisSelection ? goToView('analysis') : analyze('path')}><Icon name="layers" />Analyze</button>
            </div>
            {!analysisActive && <div className={styles.liveResultControls}>
              <label className={styles.liveSearchBox}><Icon name="search" size={17} />
                <input type="search" ref={searchInput} value={liveSearch} onChange={event => setLiveSearch(event.target.value)}
                  disabled={loading} maxLength={MAX_VIEW_QUERY} placeholder="Find a resource…" aria-label="Search live topology resources"
                  onKeyDown={event => {
                    if (event.key === 'Escape') { event.preventDefault(); setLiveSearch(''); event.currentTarget.blur(); }
                    if (event.key === 'Enter' && inventoryRows.length) {
                      inspectInventoryResource(inventoryRows[0]);
                      event.currentTarget.blur();
                    }
                  }} />
                {!liveSearch && <kbd>/</kbd>}
              </label>
              <button type="button" className={styles.secondaryBtn} aria-label="Filters and saved views"
                aria-haspopup="dialog" title="Filters and saved views (Ctrl+Shift+F)" disabled={sourceBusy}
                onClick={() => setFiltersOpen(true)}><Icon name="filter"/><span>Filters</span></button>
              <button type="button" className={styles.secondaryBtn} aria-pressed={pinnedOnly}
                disabled={!pins.size && !pinnedOnly} title={pins.size ? 'Show only pinned resources' : 'Pin a resource from its details first'}
                onClick={() => {
                  clearLiveFilters();
                  setPinnedOnly(!pinnedOnly);
                  closeSelection();
                }}><Icon name="pin" />Pinned{pins.size > 0 && ' ' + pins.size}</button>
              {collapsed && <button type="button" className={styles.secondaryBtn} onClick={() => setCollapsed(false)}
                aria-label="Show overview" title="Show overview"><Icon name="panel"/></button>}
            </div>}
          </div>}
          {hasLiveFilters && !analysisActive && <div className={styles.filterStrip}>
            <span role="status">{inventoryRows.length} of {topologyStats.nodes} resources · {filteredTopologyGraph.edges.length} of {topologyStats.edges} connections</span>
            {resultScope && <strong>{resultScope.name}</strong>}
            {focus && <>
              <strong>{focus.name}</strong>
              {[1, 2].map(hops => <button type="button" key={hops} aria-pressed={focus.hops === hops}
                onClick={() => setFocus({ ...focus, hops })}>{hops} {hops === 1 ? 'hop' : 'hops'}</button>)}
            </>}
            {selectedLiveTypes.map(type => <button type="button" key={type} onClick={() => toggleLiveResourceType(type)}>
              {SERVICE_MAP[type]?.heading || type} ×
            </button>)}
            {selectedLiveRegions.filter(name => topologyRegions.length === 1 || !topologyRegions.includes(name)).map(name =>
              <button type="button" key={name} onClick={() => setSelectedLiveRegions(current => toggleChoice(current, name))}>{name} ×</button>)}
            <button type="button" onClick={clearLiveFilters}>Clear filters</button>
          </div>}
          {!topologyStats && !loading ? <div className={styles.welcome}>
            <div className={styles.exampleNetwork} aria-hidden="true">
              <Icon name="database" size={38} /><Icon name="cloud" size={54} /><Icon name="layers" size={38} />
            </div>
            <h2>Explore your AWS network</h2>
            <p>{snapshots.length ? 'Scan AWS or open a saved scan to explore its resources.' : 'Choose a profile and region above, or try an offline example.'}</p>
            <button className={styles.secondaryBtn} type="button" disabled={sourceBusy} onClick={openSample}><Icon name="network" />Explore sample topology</button>
          </div> : null}
          {!analysisActive && topologyStats && !loading && !filteredTopologyGraph.nodes.length ? <div className={styles.emptyState}><span className={styles.emptyIcon}><Icon name="search" size={26} /></span><h2>{hasLiveFilters ? 'No matching resources' : 'No resources found'}</h2><p>{hasLiveFilters ? 'Change the search or filters to see more resources.' : 'This scan found no resources in the supported inventory.'}</p>{hasLiveFilters ? <button className={styles.secondaryBtn} type="button" onClick={clearLiveFilters}>Clear filters</button> : null}</div> : null}
          {loading ? <div className={styles.loadingOverlay} role="status" aria-live="polite"><div className={styles.scanProgressHeading}><span className={styles.loadingPulse} />{finishingScan ? 'Saving scan to this device…' : scanPhase === 'cancelling' ? 'Cancelling scan…' : scanProgress?.regions?.length ? `${scanProgress.regions.filter((item) => item.status === 'succeeded' || item.status === 'failed').length} of ${scanProgress.regions.length} regions finished` : 'Connecting to AWS…'}</div>{!finishingScan && scanProgress?.regions?.length ? <ul className={styles.scanRegionList}>{scanProgress.regions.map((item) => <li key={item.region}><strong>{item.region}</strong><span className={item.status === 'failed' ? styles.scanRegionFailed : ''}>{item.status === 'queued' ? 'Waiting' : item.status === 'succeeded' ? 'Complete' : item.status === 'failed' ? 'Failed' : `${item.completed} of ${item.total} · ${item.stage}`}</span></li>)}</ul> : null}</div> : null}
          <div className={styles.liveResultArea}>
            {liveView === 'canvas' && inventoryRows.length > 0 && <div className={styles.canvasToolActions}>
              <button type="button" onClick={() => adjustLiveZoom(1 / 1.2)} aria-label="Zoom out" title="Zoom out"><Icon name="minus" /></button>
              <span ref={zoomLabelRef}>{Math.round((cyInstanceRef.current?.zoom() || 1) * 100)}%</span>
              <button type="button" onClick={() => adjustLiveZoom(1.2)} aria-label="Zoom in" title="Zoom in"><Icon name="plus" /></button>
              <button type="button" onClick={applyZoomedFit} aria-label="Fit topology to view" title="Fit topology to view (0)"><Icon name="fit" /></button>
              <button type="button" onClick={focusFirstResult} aria-label="Focus first matching resource" title="Focus first matching resource"><Icon name="cursor" /></button>
            </div>}
            {liveView === 'canvas' && inventoryRows.length > 0 && readyGraph === topologyGraph && (
              <CanvasTools cy={cyInstanceRef.current} services={SERVICE_MAP} graph={filteredTopologyGraph}
                expanded={expanded} toggleExpanded={() => setExpanded(!expanded)}
                onArrange={arrangeTopology} onReset={() => arrangeTopology('reset')}
                onRestore={restoreLayout} canUndo={layoutHistory.past.length > 0} canRedo={layoutHistory.future.length > 0}
                labels={showLabels} onToggleLabels={() => setShowLabels(!showLabels)}/>
            )}
            <div
              ref={cyContainerRef}
              className={`${styles.cy} ${topologyGraph ? styles.cyInteractive : ''} ${inventoryActive || analysisActive ? styles.cyConcealed : ''}`}
              title={topologyGraph ? 'Drag empty canvas space to move around the topology' : undefined}
            />
            {analysisActive && topologyContext && <TopologyAnalysis key={topologyContext.loadedAt} graph={topologyGraph} context={topologyContext}
              regions={topologyRegions} services={SERVICE_MAP} planningServices={planningServiceByKey} plan={planning.planningDocument} selection={analysisSelection} setSelection={setAnalysisSelection} onShow={showResult} onInspect={revealPin}
              onPlan={openTopologyInPlanning} planDisabled={sourceBusy} edgeLabel={toDisplayEdge} />}
            {inventoryActive && inventoryRows.length ? <ResourceInventory
              key={JSON.stringify([topologyContext?.loadedAt, liveSearch, selectedLiveTypes, selectedLiveRegions, focus, pinnedOnly, resultScope?.name])}
              rows={inventoryRows} pins={pins} togglePin={togglePin} counts={counts} onAnalyze={analyze}
              selectedId={selectedNode?.id}
              onSelect={inspectInventoryResource}
            /> : null}
          </div>
          {liveView === 'canvas' && hoveredResource && !hoveredEdge && <div className={styles.edgeHint}>
            <strong>{hoveredResource.name || 'Resource'}</strong><span>{hoveredResource.resourceId}</span>
          </div>}
          {liveView === 'canvas' && hoveredEdge ? <div className={styles.edgeHint}><strong>Relationship</strong><span>{hoveredEdge.label}</span></div> : null}
        </section>
        <div className={styles.inspectorShell} hidden={!topologyGraph || analysisActive || collapsed}>
        <div className={styles.inspectorResizeHandle} role="separator" aria-label="Resize topology details" aria-orientation="vertical" aria-valuemin="220" aria-valuemax={maxInspectorWidth()} aria-valuenow={Math.round(inspectorWidth)} tabIndex={0} onPointerDown={beginInspectorResize} onPointerMove={moveInspectorResize} onPointerUp={endInspectorResize} onPointerCancel={endInspectorResize} onKeyDown={resizeInspectorByKeyboard} title="Drag left or right to resize details"><Icon name="resizeHorizontal" size={15} /></div>
        <aside ref={inspectorRef} className={styles.inspector} aria-label="Topology details">
          {comparison ? <SnapshotComparison
            key={JSON.stringify([comparison.earlier.id, comparison.earlier.capturedAt, comparison.later.id, comparison.later.capturedAt])}
            comparison={comparison}
            headingRef={comparisonHeadingRef}
            onClose={() => {
              setComparison(null);
              if (comparison.manual && !compareButtonRef.current?.disabled) compareButtonRef.current?.focus();
            }}
          /> : selectedNode ? <ResourceDetails
            node={selectedNode} service={selectedService} context={topologyContext} graph={topologyGraph}
            visible={filteredTopologyGraph} rows={inventoryRows} hidden={selectedNodeHidden}
            inventory={inventoryActive} pinned={pins.has(selectedNode.id)} history={inspectionHistory}
            onClose={closeSelection} onSelect={inspectInventoryResource} onReveal={revealPin}
            onTogglePin={togglePin} onFocus={focusResource} onAnalyze={analyze} onHistory={followHistory} describe={describeEdge}
          /> : selectedEdge ? <>
            <div className={styles.inspectorHeader}>
              <div className={styles.resourceType}><Icon name="link"/>Relationship</div>
              <button className={styles.closeButton} type="button" onClick={closeSelection} aria-label="Close relationship details">
                <Icon name="close" size={15}/>
              </button>
            </div>
            <h2>{selectedEdge.label}</h2>
            {selectedEdgeHidden && <p className={styles.filteredSelectionNote}>Hidden by the current filter</p>}
            <dl className={styles.detailsList}>
              {[['From', 'source'], ['To', 'target']].map(([label, key]) => <div key={key}>
                <dt>{label}</dt>
                <dd><button type="button" className={styles.endpointLink} onClick={() => {
                  const resource = topologyGraph.nodes.find(node => node.data.id === selectedEdge[key + 'Id']);
                  if (resource) revealPin(resource.data);
                }}>{selectedEdge[key]}<Icon name="arrowRight"/></button></dd>
              </div>)}
            </dl>
            <button type="button" className={styles.secondaryBtn}
              onClick={() => analyze('compare', selectedEdge.sourceId, selectedEdge.targetId)}>
              <Icon name="compare"/>Compare endpoints
            </button>
          </> : topologyGraph && <TopologyOverview
            graph={topologyGraph} visible={filteredTopologyGraph} filtered={hasLiveFilters}
            counts={resourceCounts} services={SERVICE_MAP} selectedTypes={selectedLiveTypes}
            toggleType={toggleLiveResourceType} onCollapse={() => setCollapsed(true)} pins={pins} onSelect={revealPin} onUnpin={togglePin} />}
        </aside>
        </div>
      </div>
      </div>
      {pendingPlanImport ? (
        <dialog
          className={styles.importDialog}
          ref={planImportDialogRef}
          aria-labelledby="import-plan-title"
          onCancel={(event) => { event.preventDefault(); finishPlanImport('cancel'); }}
        >
          <span className={styles.dialogIcon}><Icon name="layers" size={20} /></span>
          <h2 id="import-plan-title">{{
            full: isFile ? 'Plan from file' : 'Plan from full scan',
            filtered: 'Plan from filtered results',
            path: 'Plan from traced path'
          }[pendingPlanImport.scope]}</h2>
          <p>{pendingPlanImport.scope === 'filtered'
            ? 'This imports supported resources that match the current filters. A connection is omitted if either endpoint is filtered out or unsupported by the planner.'
            : pendingPlanImport.warnAboutHiddenResources
              ? 'All importable resources from the scan are included, even those hidden by filters.'
              : 'Choose where to add these resources.'}</p>
          <p className={styles.importDestination}>Current architecture <strong>{pendingPlanImport.destination}</strong></p>
          <div className={styles.importSummary}><span>{pendingPlanImport.graph.nodes.length} resource{pendingPlanImport.graph.nodes.length === 1 ? '' : 's'}</span><span>{pendingPlanImport.graph.edges.length} connection{pendingPlanImport.graph.edges.length === 1 ? '' : 's'}</span></div>
          <div className={styles.importChoices}>
            <button className={`${styles.importChoice} ${styles.importChoicePrimary}`} type="button" onClick={() => finishPlanImport('new')}><strong>Create new architecture</strong><span>Save these resources as a separate plan and keep your current architecture.</span></button>
            <button className={styles.importChoice} type="button" onClick={() => finishPlanImport('append')}><strong>Add to current architecture</strong><span>Keep your existing work and add new resources and connections.</span></button>
            <button className={styles.importChoice} type="button" onClick={() => finishPlanImport('replace')}><strong>Replace current canvas</strong><span>Replace existing services and connections with these resources.</span></button>
          </div>
          <div className={styles.dialogActions}><button className={styles.secondaryBtn} type="button" onClick={() => finishPlanImport('cancel')}>Cancel</button></div>
        </dialog>
      ) : null}
    </section>
  </main>;
}
