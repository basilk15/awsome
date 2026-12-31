import PlanSummary from './planning/PlanSummary.jsx';
import { boundsOf, boxSelection, centerNodes, copySelection, pasteSelection, rowOrColumn, selectionSnapshot, translateSelection, translation } from './planning/selection.mjs';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LayoutMenu } from './CanvasTools.jsx';
import { connectionOffsets, edgeEndpoints } from './planning/connectionGeometry.mjs';
import { arrangeGraph } from './graphLayout.mjs';
import { PLANNING_SERVICES, planningServiceByKey } from './planning/services.mjs';
import { getKeyboardZoomDirection, getWheelZoomFactor, getZoomedCanvasViewport } from './liveCanvas.mjs';
import Icon from './Icon.jsx';
import PlanOverview from './PlanOverview.jsx';
import TerraformPlanReview from './planning/TerraformPlanReview.jsx';
import ArchitectureComparison from './planning/ArchitectureComparison.jsx';
import ArchitectureTemplates, { PlannerStart } from './planning/ArchitectureTemplates.jsx';
import styles from '../styles/Home.module.css';
import { PLANNING_ICON_PATHS, embeddedServiceIcons } from './planning/icons.js';
import { downloadBlob } from './download.mjs';
import { planningMarkdown, planningMermaid } from './planning/handoff.mjs';
import {
  MAX_PLANNING_CONNECTION_LABEL_LENGTH,
  reverseConnection,
  reversibleConnectionIds,
  updatePlanningConnectionLabel
} from './planning/connectionLabels.mjs';
import {
  createPlanningSvgArtifact,
  downloadPlanningSvgArtifact,
  planningPng,
  svgFilename
} from './planning/canvasExport.mjs';
import {
  changePlanningNodeService,
  DEFAULT_PLANNING_ZOOM,
  isSourceLinkedPlanningNode,
  MAX_SERVICE_NOTE_LENGTH,
  MAX_PLANNING_EDGES,
  MAX_PLANNING_NODE_NAME_LENGTH,
  MAX_PLANNING_NODES,
  MAX_PLANNING_ZOOM,
  MIN_PLANNING_ZOOM
} from './planningDocument.mjs';
import { getArchitecturePickerRows } from './planning/architecturePicker.mjs';
import { findPlanningNodes, findServicePlacement, fitPlanningNodes, panToPlanningNode, panToRevealPlanningNode } from './planning/navigation.mjs';
import { buildPlanningTemplateGraph } from './planning/templates.mjs';
import {
  DEFAULT_NODE_HEIGHT as DEFAULT_PLANNING_NODE_HEIGHT,
  DEFAULT_NODE_WIDTH as DEFAULT_PLANNING_NODE_WIDTH,
  PLANNING_CANVAS_SIZE
} from './planning/liveTopology.mjs';

const PLANNING_SERVICE_DETAILS = {
  ec2: ['Resizable virtual servers for applications and workloads.', 'Run web apps, APIs, batch jobs, or self-managed software.'],
  lambda: ['Serverless compute that runs code in response to events.', 'Process uploads, run scheduled jobs, and build event-driven APIs.'],
  ecs: ['Managed container orchestration for Docker workloads.', 'Deploy containerized web services and background workers.'],
  eks: ['Managed Kubernetes control plane on AWS.', 'Run Kubernetes applications with AWS networking and identity integration.'],
  fargate: ['Serverless compute capacity for containers.', 'Run containers without managing EC2 hosts or cluster capacity.'],
  beanstalk: ['Platform service for deploying web applications.', 'Launch web apps quickly with managed scaling, load balancing, and health checks.'],
  batch: ['Managed scheduling and execution for batch workloads.', 'Run large-scale ETL, simulations, and queue-driven processing.'],
  s3: ['Highly durable object storage for files and data.', 'Store uploads, static websites, backups, data lakes, and media.'],
  ebs: ['Persistent block storage for EC2 instances.', 'Attach database volumes or durable disks to virtual servers.'],
  efs: ['Elastic shared file storage for Linux workloads.', 'Share files across EC2, containers, and serverless workloads.'],
  fsx: ['Managed high-performance file systems.', 'Run Windows, Lustre, NetApp, or OpenZFS file workloads.'],
  gateway: ['Hybrid storage bridge between on-premises systems and AWS.', 'Extend local backup, file, and tape workflows into AWS storage.'],
  rds: ['Managed relational databases with automated operations.', 'Host application databases with backups, patching, and high availability.'],
  aurora: ['Cloud-native relational database compatible with MySQL and PostgreSQL.', 'Run high-throughput transactional applications with managed scaling.'],
  dynamodb: ['Serverless NoSQL key-value and document database.', 'Serve low-latency application state, sessions, catalogs, and events.'],
  elasticache: ['In-memory cache and data store service.', 'Cache database reads, manage sessions, and power real-time features.'],
  redshift: ['Managed cloud data warehouse.', 'Analyze large business datasets with SQL and BI tools.'],
  neptune: ['Managed graph database service.', 'Model relationships for fraud detection, recommendations, and knowledge graphs.'],
  vpc: ['Isolated virtual network for AWS resources.', 'Define subnets, routing, security boundaries, and private connectivity.'],
  subnet: ['A segmented IP range inside an Amazon VPC.', 'Place workloads in public or private network zones and availability zones.'],
  igw: ['A gateway that connects a VPC to the public internet.', 'Provide internet routing for resources in public subnets.'],
  nat: ['A managed gateway for outbound internet access from private subnets.', 'Let private workloads reach external services without accepting inbound internet traffic.'],
  route_table: ['A collection of routing rules applied to VPC subnets.', 'Direct network traffic toward gateways, appliances, and other destinations.'],
  vpc_endpoint: ['Private connectivity from a VPC to supported AWS and endpoint services.', 'Keep service traffic on the AWS network instead of traversing the public internet.'],
  vpc_peering: ['A private network connection between two VPCs.', 'Exchange routes between the requester and accepter VPCs.'],
  egress_only_igw: ['IPv6-only outbound internet connectivity for a VPC.', 'Allow outbound IPv6 traffic without permitting unsolicited inbound connections.'],
  transit_gateway: ['A regional network hub that connects VPCs and hybrid networks.', 'Centralize routing across many attached networks.'],
  transit_gateway_attachment: ['The connection from a transit gateway to a VPC or other network.', 'Carries traffic between the transit gateway and its attached resource.'],
  transit_gateway_route_table: ['Routing rules for a transit gateway.', 'Choose the attachment that receives traffic for each destination.'],
  alb: ['Layer 7 load balancing for HTTP and HTTPS applications.', 'Route application requests across healthy services using host and path rules.'],
  nlb: ['High-performance Layer 4 load balancing for TCP, UDP, and TLS.', 'Distribute low-latency network traffic across healthy targets.'],
  listener: ['An entry point on a load balancer with a protocol and port.', 'Accept connections and evaluate its routing rules.'],
  listener_rule: ['A condition and action evaluated by a load balancer listener.', 'Forward, redirect, or respond to matching traffic.'],
  target_group: ['A set of registered targets behind an Elastic Load Balancer.', 'Apply a routing and health-check policy to a workload.'],
  target_ec2: ['An EC2 instance registered with a load-balancer target group.', 'Receive traffic on the configured target port.'],
  target_ip: ['An IP address registered with a load-balancer target group.', 'Route traffic to private IP workloads such as containers or on-premises targets.'],
  target_lambda: ['A Lambda function registered with an Application Load Balancer target group.', 'Invoke serverless code from HTTP(S) requests.'],
  target_alb: ['An Application Load Balancer registered with an NLB target group.', 'Chain a Network Load Balancer to an Application Load Balancer.'],
  elb: ['Managed load balancers for distributing application traffic.', 'Route requests across healthy instances, containers, or IP targets.'],
  cloudfront: ['Global content delivery network.', 'Accelerate websites, APIs, video, and downloads at edge locations.'],
  route53: ['Scalable DNS and traffic routing service.', 'Manage domains, health checks, and failover or latency-based routing.'],
  api: ['Managed service for publishing and securing APIs.', 'Expose REST, HTTP, and WebSocket APIs to clients and partners.'],
  transit: ['Central hub for VPC and on-premises network connectivity.', 'Connect many VPCs and hybrid networks through a shared routing layer.'],
  iam: ['Identity and access management for AWS resources.', 'Control who can sign in and what people or workloads can do.'],
  sg: ['Stateful virtual firewall for AWS resources.', 'Control allowed inbound and outbound traffic for workloads and databases.'],
  kms: ['Managed service for creating and controlling encryption keys.', 'Encrypt application data, secrets, disks, databases, and S3 objects.'],
  waf: ['Web application firewall for HTTP(S) traffic.', 'Block malicious requests and protect public websites and APIs.'],
  secrets: ['Managed storage and rotation for sensitive values.', 'Keep database credentials, API keys, and tokens out of code.'],
  cognito: ['Managed authentication and user identity service.', 'Add sign-up, sign-in, MFA, and federation to customer-facing apps.'],
  sqs: ['Durable managed message queues.', 'Decouple services and absorb bursts in asynchronous workloads.'],
  sns: ['Managed publish-subscribe notifications.', 'Fan out events to queues, functions, email, SMS, and HTTPS endpoints.'],
  eventbridge: ['Serverless event bus for AWS and SaaS events.', 'Connect application events to downstream workflows and services.'],
  stepfunctions: ['Visual workflow orchestration service.', 'Coordinate multi-step processes, retries, approvals, and long-running jobs.'],
  athena: ['Serverless SQL queries directly over data in S3.', 'Explore logs and data-lake files without provisioning a database.'],
  glue: ['Serverless data integration and ETL service.', 'Prepare, catalog, and transform data for analytics and ML.'],
  kinesis: ['Managed streaming data platform.', 'Ingest and process events, clickstreams, telemetry, and logs in real time.'],
  opensearch: ['Managed search and analytics engine.', 'Power full-text search, log analytics, and observability dashboards.'],
  quicksight: ['Cloud business intelligence and dashboard service.', 'Share interactive analytics dashboards with business users.'],
  cloudwatch: ['Monitoring, logs, metrics, alarms, and dashboards.', 'Observe applications, trigger alerts, and troubleshoot production systems.'],
  cloudformation: ['Infrastructure as code for AWS resources.', 'Create repeatable environments from version-controlled templates.'],
  cloudtrail: ['Audit trail of AWS API activity and account events.', 'Investigate changes, support compliance, and monitor account actions.'],
  ssm: ['Operational management tools for AWS and hybrid resources.', 'Patch servers, manage parameters, run commands, and automate operations.'],
  bedrock: ['Managed foundation models and generative AI capabilities.', 'Build AI assistants, content generation, and retrieval-augmented applications.'],
  sagemaker: ['Managed platform for building and deploying machine learning.', 'Train models, run notebooks, and host inference endpoints.'],
  rekognition: ['AI service for image and video analysis.', 'Detect labels, text, faces, and unsafe content in media workflows.']
};

const MIN_PLANNING_NODE_WIDTH = 126;
const MIN_PLANNING_NODE_HEIGHT = 68;

function getPlanningNodeVisualStyle(node) {
  const widthRatio = (node.width || DEFAULT_PLANNING_NODE_WIDTH) / DEFAULT_PLANNING_NODE_WIDTH;
  const heightRatio = (node.height || DEFAULT_PLANNING_NODE_HEIGHT) / DEFAULT_PLANNING_NODE_HEIGHT;
  const scale = Math.min(2.2, Math.max(0.85, Math.sqrt(widthRatio * heightRatio)));
  const fontSize = Math.round(14 * scale * 10) / 10;
  const padding = Math.round(9 * Math.min(scale, 1.55));
  const contentHeight = (node.height || DEFAULT_PLANNING_NODE_HEIGHT) - 2 * padding - 3;
  return {
    '--node-icon-size': `${Math.round(42 * scale)}px`,
    '--node-icon-image-size': `${Math.round(32 * scale)}px`,
    '--node-icon-radius': `${Math.round(8 * scale)}px`,
    '--node-label-size': `${fontSize}px`,
    '--node-label-lines': Math.max(1, Math.floor(contentHeight / (fontSize * 1.3))),
    '--node-content-gap': `${Math.round(7 * scale)}px`,
    '--node-content-padding': `${padding}px`
  };
}

function PlanningServiceIcon({ service, small = false }) {
  const src = PLANNING_ICON_PATHS[service.key];
  return <span className={`${styles.serviceIcon} ${small ? styles.serviceIconSmall : ''}`} style={{ '--service-color': service.color }}>
    {src ? <img src={src} alt="" /> : <span>{service.name.replace('Amazon ', '').replace('AWS ', '').split(' ').map((word) => word[0]).join('').slice(0, 2)}</span>}
  </span>;
}

function PlanningConnectionLabelField({ edge, otherNodeName, onCommit }) {
  const [draft, setDraft] = useState(edge.label || '');

  useEffect(() => {
    setDraft(edge.label || '');
  }, [edge.id, edge.label]);

  const commit = () => {
    const normalized = draft.trim();
    setDraft(normalized);
    onCommit(edge.id, normalized);
  };

  return <label className={styles.connectionLabelField}>
    <span>Connection label</span>
    <input
      value={draft}
      maxLength={MAX_PLANNING_CONNECTION_LABEL_LENGTH}
      data-connection-id={edge.id}
      placeholder="e.g. sends HTTPS traffic"
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          event.stopPropagation();
          setDraft(edge.label || '');
          event.currentTarget.select();
        }
      }}
      aria-label={`Connection label with ${otherNodeName || 'service'}`}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onBlur={commit}
    />
  </label>;
}

function PlanningServiceNameField({ node, inputRef, onEdit }) {
  const [draft, setDraft] = useState(null);
  const originalNameRef = useRef(node.name);
  const hasEditedRef = useRef(false);

  const applyName = (name) => {
    if (name === node.name) return;
    onEdit(node.id, name, { coalesce: hasEditedRef.current });
    hasEditedRef.current = true;
  };

  return <label className={styles.nodeNameField}>
    <span>Display name</span>
    <input ref={inputRef} value={draft ?? node.name} maxLength={MAX_PLANNING_NODE_NAME_LENGTH}
      aria-label="Planning node display name"
      onFocus={() => {
        originalNameRef.current = node.name;
        hasEditedRef.current = false;
      }}
      onChange={(event) => {
        const value = event.currentTarget.value;
        const validName = value.trim().slice(0, MAX_PLANNING_NODE_NAME_LENGTH).trimEnd();
        setDraft(value);
        applyName(validName || originalNameRef.current);
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || !['Enter', 'Escape'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'Escape') applyName(originalNameRef.current);
        event.currentTarget.blur();
      }}
    />
  </label>;
}

const FINDER_PAGE_SIZE = 30;

function PlanningFinder({ nodes, edges, onChoose }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(FINDER_PAGE_SIZE);
  const triggerRef = useRef(null);
  const inputRef = useRef(null);
  const resultsRef = useRef(null);
  const [unconnectedOnly, setUnconnectedOnly] = useState(false);
  const results = useMemo(() => {
    if (!open) return [];
    const matches = findPlanningNodes(nodes, planningServiceByKey, query);
    if (!unconnectedOnly) return matches;
    const connected = new Set(edges.flatMap(edge => [edge.source, edge.target]));
    return matches.filter(node => !connected.has(node.id));
  }, [nodes, edges, open, query, unconnectedOnly]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    function openFinder(event) {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'f') return;
      if (!nodes.length || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      event.preventDefault();
      setOpen(true);
      inputRef.current?.focus();
      inputRef.current?.select();
    }
    window.addEventListener('keydown', openFinder);
    return () => window.removeEventListener('keydown', openFinder);
  }, [nodes.length]);

  const choose = (node) => {
    setOpen(false);
    onChoose(node);
  };

  return <div className={styles.plannerFinder} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={(event) => {
    if (open && ['ArrowDown', 'ArrowUp'].includes(event.key) && !event.nativeEvent.isComposing) {
      const buttons = [...resultsRef.current.querySelectorAll('button')];
      const current = buttons.indexOf(document.activeElement);
      if (!buttons.length) return;
      event.preventDefault();
      const next = event.key === 'ArrowDown' ? Math.min(current + 1, buttons.length - 1) : current - 1;
      (buttons[next] || inputRef.current).focus();
      return;
    }
    if (!open || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
    triggerRef.current?.focus();
  }}>
    <button ref={triggerRef} type="button" className={styles.secondaryBtn} disabled={!nodes.length}
      aria-label="Find in plan" title="Find in plan (Ctrl+F / ⌘F)" aria-keyshortcuts="Control+f Meta+f"
      aria-expanded={open} aria-controls={open ? 'planning-finder-panel' : undefined}
      onClick={() => {
        setQuery('');
        setLimit(FINDER_PAGE_SIZE);
        setOpen(!open);
      }}>
      <Icon name="search" size={15} /><span>Find in plan</span>
    </button>
    {open ? <div id="planning-finder-panel" className={styles.plannerFinderPanel} role="search" aria-label="Find services in this architecture">
      <label className={styles.searchBox}><Icon name="search" size={15} /><input
        ref={inputRef} value={query} placeholder="Name, service, notes or resource ID" aria-label="Find a service in this architecture"
        onChange={(event) => { setQuery(event.target.value); setLimit(FINDER_PAGE_SIZE); }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && results.length && !event.nativeEvent.isComposing) {
            event.preventDefault();
            choose(results[0]);
          }
        }}
      /></label>
      <label className={styles.finderFilter}><input type="checkbox" checked={unconnectedOnly}
        onChange={event => { setUnconnectedOnly(event.target.checked); setLimit(FINDER_PAGE_SIZE); }} />
        Only services without connections
      </label>
      <div ref={resultsRef} className={styles.plannerFinderResults}>
        {results.slice(0, limit).map((node) => {
          const service = planningServiceByKey.get(node.serviceKey);
          const name = node.name || service?.name || 'Untitled service';
          const subtitle = [service?.name !== name && service?.name, node.region, node.targetAvailabilityZone, node.resourceId].filter(Boolean).join(' · ');
          return <button type="button" key={node.id} className={styles.plannerFinderResult} onClick={() => choose(node)}>
            <PlanningServiceIcon service={service} small />
            <span><strong>{name}</strong>{subtitle ? <small>{subtitle}</small> : null}</span>
          </button>;
        })}
        {results.length > limit ? <button type="button" className={styles.secondaryBtn} onClick={() => setLimit(limit + FINDER_PAGE_SIZE)}>
          Show {Math.min(FINDER_PAGE_SIZE, results.length - limit)} more
        </button> : null}
      </div>
      <p role="status">{results.length ? `${results.length} ${results.length === 1 ? 'service' : 'services'}` : unconnectedOnly ? 'No unconnected services match.' : 'No services match your search.'}</p>
    </div> : null}
  </div>;
}

export default function PlanningWorkspace({ planning, pendingFit }) {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [search, setSearch] = useState('');
  const {
    planningDocument,
    nodes,
    edges,
    canvasZoom,
    canvasPan,
    feedback,
    dismissFeedback,
    lastSavedAt,
    saveIssue,
    setNodes,
    setEdges,
    setCanvasZoom,
    setCanvasPan,
    renameDocument,
    createNewArchitecture,
    createArchitectureFromGraph,
    duplicateArchitecture,
    importArchitecture,
    clipboard,
    setClipboard,
    terraformReview,
    finishTerraformReview,
    exportArchitecture,
    librarySummaries,
    readSavedArchitecture,
    openArchitecture,
    deleteArchitecture,
    undo,
    redo,
    canUndo,
    canRedo
  } = planning;
  const [selection, setSelection] = useState(() => new Set());
  const selectedNodes = useMemo(() => nodes.filter(node => selection.has(node.id)), [nodes, selection]);
  const selectedId = selectedNodes.length === 1 ? selectedNodes[0].id : null;
  const setSelectedId = useCallback(id => setSelection(new Set(id ? [id] : [])), []);
  const [editorIssue, setEditorIssue] = useState('');
  const [copyNotice, setCopyNotice] = useState('');
  useEffect(() => {
    if (!copyNotice) return;
    const timer = window.setTimeout(() => setCopyNotice(''), 4500);
    return () => window.clearTimeout(timer);
  }, [copyNotice, clipboard]);
  const [snap, setSnap] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const noteEdited = useRef(false);
  const [paletteHidden, setPaletteHidden] = useState(() => window.matchMedia('(max-width: 520px)').matches);
  const [detailsHidden, setDetailsHidden] = useState(false);
  const groupMoved = useRef(false);
  const [favorites, setFavorites] = useState(() => {
    try {
      const keys = JSON.parse(window.localStorage.getItem('awsome.favorite-services')) || [];
      return new Set(keys.filter(key => planningServiceByKey.has(key)));
    } catch { return new Set(); }
  });
  function toggleFavorite(key) {
    const next = new Set(favorites);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setFavorites(next);
    try { window.localStorage.setItem('awsome.favorite-services', JSON.stringify([...next])); }
    catch { setEditorIssue('Favorites are available for this session only. Local storage is unavailable.'); }
  }
  const [canvasTool, setCanvasTool] = useState('select');
  const [connectionDrag, setConnectionDrag] = useState(null);
  const [connectionSourceId, setConnectionSourceId] = useState(null);
  const [draggingId, setDraggingId] = useState(null);
  const [nodePreview, setNodePreview] = useState(null);
  const [panPreview, setPanPreview] = useState(null);
  const [paletteWidth, setPaletteWidth] = useState(252);
  const [isCanvasPanning, setIsCanvasPanning] = useState(false);
  const [selectionBox, setSelectionBox] = useState(null);
  const [removalHover, setRemovalHover] = useState(false);
  const [nameDraft, setNameDraft] = useState(planningDocument.name);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const comparisonDialogRef = useRef(null);
  const cancelNameBlurRef = useRef(false);
  const architectureNameRef = useRef(null);
  const canvasRef = useRef(null);
  const canvasZoomRef = useRef(canvasZoom);
  const canvasPanRef = useRef(canvasPan);
  const pendingRevealIdRef = useRef(null);
  const importInputRef = useRef(null);
  const importRequestRef = useRef(null);
  const fileActionsTriggerRef = useRef(null);
  const templateTriggerRef = useRef(null);
  const nodeInteractionRef = useRef(null);
  const canvasPanInteractionRef = useRef(null);
  const canvasPanDidMoveRef = useRef(false);
  const paletteResizeRef = useRef(null);
  const documentPickerRef = useRef(null);
  const documentPickerTriggerRef = useRef(null);
  const paletteRef = useRef(null);
  const planningInspectorRef = useRef(null);
  const [documentMenuOpen, setDocumentMenuOpen] = useState(false);
  useEffect(() => () => {
    if (nodeInteractionRef.current?.frame != null) window.cancelAnimationFrame(nodeInteractionRef.current.frame);
    if (canvasPanInteractionRef.current?.frame != null) window.cancelAnimationFrame(canvasPanInteractionRef.current.frame);
  }, []);
  canvasZoomRef.current = canvasZoom;
  canvasPanRef.current = panPreview || canvasPan;
  const categories = ['All', ...new Set(PLANNING_SERVICES.map((service) => service.category))];
  const query = search.trim().toLowerCase();
  const availableServices = PLANNING_SERVICES.filter(service =>
    (selectedCategory === 'All' || service.category === selectedCategory || (selectedCategory === 'Favorites' && favorites.has(service.key))) &&
    query.split(/\s+/).every(word => [service.name, service.key, service.category].join(' ').toLowerCase().includes(word))
  );
  const serviceLimitReached = nodes.length >= MAX_PLANNING_NODES;
  const connectionLimitReached = edges.length >= MAX_PLANNING_EDGES;
  const displayNodes = nodePreview?.ids ? translateSelection(nodes, nodePreview.ids, nodePreview) : nodePreview ? nodes.map((node) => node.id === nodePreview.id ? { ...node, ...nodePreview } : node) : nodes;
  const displayNodeById = new Map(displayNodes.map((node) => [node.id, node]));
  const connectionLanes = useMemo(() => connectionOffsets(edges), [edges]);
  const reversible = useMemo(() => reversibleConnectionIds(edges), [edges]);
  const displayPan = panPreview || canvasPan;
  const selectedNode = nodes.find((node) => node.id === selectedId);
  const selectedNodeService = planningServiceByKey.get(selectedNode?.serviceKey);
  const selectedNodeIsSourceLinked = selectedNode && isSourceLinkedPlanningNode(selectedNode);
  const selectedServiceDetails = selectedNode ? PLANNING_SERVICE_DETAILS[selectedNode.serviceKey] : null;
  const selectedConnections = selectedNode
    ? edges.filter((edge) => edge.source === selectedNode.id || edge.target === selectedNode.id)
    : [];
  const drawingSource = nodes.find((node) => node.id === connectionDrag?.sourceId);
  const drawingTarget = nodes.find((node) => node.id === connectionDrag?.targetId);
  const connectionSource = nodes.find((node) => node.id === connectionSourceId);
  const previewConnection = drawingSource && connectionDrag?.point ? (() => {
    const sourceCenter = { x: drawingSource.x + (drawingSource.width || DEFAULT_PLANNING_NODE_WIDTH) / 2, y: drawingSource.y + (drawingSource.height || DEFAULT_PLANNING_NODE_HEIGHT) / 2 };
    const targetCenter = drawingTarget
      ? { x: drawingTarget.x + (drawingTarget.width || DEFAULT_PLANNING_NODE_WIDTH) / 2, y: drawingTarget.y + (drawingTarget.height || DEFAULT_PLANNING_NODE_HEIGHT) / 2 }
      : connectionDrag.point;
    const delta = { x: targetCenter.x - sourceCenter.x, y: targetCenter.y - sourceCenter.y };
    const sourceScale = Math.min(
      (drawingSource.width || DEFAULT_PLANNING_NODE_WIDTH) / 2 / Math.max(1, Math.abs(delta.x)),
      (drawingSource.height || DEFAULT_PLANNING_NODE_HEIGHT) / 2 / Math.max(1, Math.abs(delta.y))
    );
    const targetScale = drawingTarget ? Math.min(
      (drawingTarget.width || DEFAULT_PLANNING_NODE_WIDTH) / 2 / Math.max(1, Math.abs(delta.x)),
      (drawingTarget.height || DEFAULT_PLANNING_NODE_HEIGHT) / 2 / Math.max(1, Math.abs(delta.y))
    ) : 0;
    return {
      x1: sourceCenter.x + delta.x * sourceScale,
      y1: sourceCenter.y + delta.y * sourceScale,
      x2: targetCenter.x - delta.x * targetScale,
      y2: targetCenter.y - delta.y * targetScale
    };
  })() : null;
  const libraryOptions = librarySummaries.some((summary) => summary.id === planningDocument.id)
    ? librarySummaries
    : [{
        id: planningDocument.id,
        name: planningDocument.name,
        updatedAt: planningDocument.updatedAt,
        nodeCount: nodes.length,
        edgeCount: edges.length
      }, ...librarySummaries];
  const selectedArchitecture = libraryOptions.find((summary) => summary.id === planningDocument.id) || {
    name: planningDocument.name,
    nodeCount: nodes.length,
    edgeCount: edges.length
  };
  const autoSaving = feedback?.text === 'Saving changes…';
  const routineSaveFeedback = autoSaving || feedback?.text === 'Saved locally on this device.';
  const connectionHint = connectionLimitReached
    ? 'Connection limit reached. Remove a connection to add another.'
    : canvasTool === 'select'
      ? selectedNodes.length > 1 ? `${selectedNodes.length} selected · Drag together or press Esc to clear` : 'Shift-click or Shift-drag to select a group.'
      : nodes.length < 2
        ? 'Add at least two services to connect them.'
        : connectionSource
          ? `From ${connectionSource.name}. Choose a destination service or press Esc to exit Connect.`
          : 'Click two services or drag from one to another. With a keyboard, press Enter on each.';

  useEffect(() => {
    setNameDraft(planningDocument.name);
  }, [planningDocument.id, planningDocument.name]);

  useEffect(() => {
    if (planningInspectorRef.current) planningInspectorRef.current.scrollTop = 0;
  }, [selectedId, planningDocument.id]);

  useEffect(() => {
    setSelectedId(null);
    setEditorIssue('');
    setCopyNotice('');
    setCanvasTool('select');
    setConnectionDrag(null);
    setConnectionSourceId(null);
    setNodePreview(null);
    setPanPreview(null);
    setSelectionBox(null);
  }, [planningDocument.id]);

  const commitDocumentName = () => {
    if (cancelNameBlurRef.current) {
      cancelNameBlurRef.current = false;
      return;
    }
    if (!renameDocument(nameDraft)) setNameDraft(planningDocument.name);
  };

  const focusPlanningNode = (node) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setCanvasTool('select');
    setConnectionDrag(null);
    setConnectionSourceId(null);
    setDetailsHidden(false);
    setSelectedId(node.id);
    const pan = panToPlanningNode(node, canvasZoomRef.current, canvas.getBoundingClientRect());
    canvasPanRef.current = pan;
    setCanvasPan(pan);
    const element = [...canvas.querySelectorAll('[data-planning-node-id]')]
      .find((candidate) => candidate.dataset.planningNodeId === node.id);
    element?.querySelector("button")?.focus({ preventScroll: true });
  };

  const revealPlanningNode = useCallback((node) => {
    if (!canvasRef.current) return;
    const current = canvasPanRef.current;
    const pan = panToRevealPlanningNode(node, canvasZoomRef.current, current, canvasRef.current.getBoundingClientRect());
    if (pan.x === current.x && pan.y === current.y) return;
    canvasPanRef.current = pan;
    setCanvasPan(pan);
  }, [setCanvasPan]);

  useLayoutEffect(() => {
    const id = pendingRevealIdRef.current;
    if (!id) return;
    pendingRevealIdRef.current = null;
    const node = nodes.find((node) => node.id === id);
    if (node) revealPlanningNode(node);
  }, [nodes, revealPlanningNode]);

  const applyPlanningViewport = useCallback((viewport) => {
    canvasZoomRef.current = viewport.zoom;
    canvasPanRef.current = viewport.pan;
    setCanvasZoom(viewport.zoom);
    setCanvasPan(viewport.pan);
  }, [setCanvasZoom, setCanvasPan]);

  const fitArchitecture = () => {
    const viewport = fitPlanningNodes(nodes, canvasRef.current.getBoundingClientRect());
    if (viewport) applyPlanningViewport(viewport);
  };

  useLayoutEffect(() => {
    if (!pendingFit.current || !nodes.length) return;
    pendingFit.current = false;
    const viewport = fitPlanningNodes(nodes, canvasRef.current.getBoundingClientRect());
    if (viewport) applyPlanningViewport(viewport);
  }, [nodes, pendingFit, applyPlanningViewport]);

  // Only follow a resize if the old viewport was still fitted. A manual
  // zoom, pan or change to the diagram bounds must keep the user's view.
  useLayoutEffect(() => {
    if (!nodes.length) return;
    const canvas = canvasRef.current;
    let size = canvas.getBoundingClientRect();
    const observer = new ResizeObserver(() => {
      const next = canvas.getBoundingClientRect();
      if (!next.width || !next.height || (next.width === size.width && next.height === size.height)) return;
      const previousFit = fitPlanningNodes(nodes, size);
      size = next;
      const pan = canvasPanRef.current;
      if (previousFit?.zoom !== canvasZoomRef.current || previousFit.pan.x !== pan.x || previousFit.pan.y !== pan.y) return;
      applyPlanningViewport(fitPlanningNodes(nodes, next));
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [nodes, applyPlanningViewport]);

  function arrangePlan(layout) {
    const placed = arrangeGraph(nodes, edges, layout, PLANNING_CANVAS_SIZE);
    if (!placed) {
      setEditorIssue('These services cannot fit without overlap. Try smaller cards or fewer services.');
      return;
    }
    setEditorIssue('');
    pendingFit.current = true;
    setNodes(centerNodes(placed));
  }

  const createFromTemplate = (template) => {
    const existingNames = new Set([planningDocument.name,
      ...libraryOptions.filter(({ id }) => id !== planningDocument.id).map(({ name }) => name)]);
    let name = template.name;
    for (let number = 2; existingNames.has(name); number++) name = `${template.name} (${number})`;
    const graph = buildPlanningTemplateGraph(template);
    graph.nodes = centerNodes(graph.nodes);
    const viewport = fitPlanningNodes(graph.nodes, canvasRef.current.getBoundingClientRect());
    try {
      createArchitectureFromGraph({ ...graph, viewport }, name);
      pendingFit.current = true;
    } catch (error) {
      return `Could not create the architecture. ${error.message}`;
    }
  };

  const handleDocumentNameKeyDown = (event) => {
    if (event.nativeEvent.isComposing || !['Enter', 'Escape'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      cancelNameBlurRef.current = true;
      setNameDraft(planningDocument.name);
    }
    event.currentTarget.blur();
  };

  const handleDocumentMenuKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setDocumentMenuOpen(false);
      documentPickerTriggerRef.current?.focus();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const options = [...(documentPickerRef.current?.querySelectorAll('[role="menuitemradio"]') || [])];
    if (!options.length) return;
    event.preventDefault();
    const currentIndex = options.indexOf(document.activeElement);
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? options.length - 1
        : (currentIndex + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options[nextIndex]?.focus();
  };

  const [exporting, setExporting] = useState(false);

  async function exportPlan(format) {
    setEditorIssue('');
    setExporting(true);
    try {
      const filename = svgFilename(planningDocument.name).replace(/\.svg$/, '.' + format);
      if (format === 'md' || format === 'mmd') {
        const report = format === 'md' ? planningMarkdown(planningDocument) : planningMermaid(planningDocument);
        const mime = format === 'md' ? 'text/markdown' : 'text/plain';
        downloadBlob(new Blob([report], { type: mime + ';charset=utf-8' }), filename);
        return;
      }
      const icons = await embeddedServiceIcons(nodes);
      const artifact = createPlanningSvgArtifact(planningDocument, PLANNING_SERVICES, { icons, showLabels });
      if (format === 'png') downloadBlob(await planningPng(artifact), filename);
      else downloadPlanningSvgArtifact(artifact);
    } catch (error) {
      setEditorIssue(`Could not export the architecture. ${error.message}`);
    } finally {
      setExporting(false);
    }
  }

  const handleImportFile = async (event) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    importRequestRef.current = file;
    try {
      const text = await file.text();
      if (importInputRef.current === input && importRequestRef.current === file) importArchitecture(text, file.name);
    } catch (error) {
      if (importInputRef.current === input && importRequestRef.current === file) importArchitecture('', `${file.name} (${error.message})`);
    } finally {
      if (importRequestRef.current === file) importRequestRef.current = null;
    }
  };

  const zoomPlanningCanvas = useCallback((factor, clientPoint) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nextViewport = getZoomedCanvasViewport({
      zoom: canvasZoomRef.current,
      pan: canvasPanRef.current,
      cursor: clientPoint
        ? { x: clientPoint.clientX - rect.left, y: clientPoint.clientY - rect.top }
        : { x: rect.width / 2, y: rect.height / 2 },
      factor,
      minZoom: MIN_PLANNING_ZOOM,
      maxZoom: MAX_PLANNING_ZOOM,
      viewport: { width: rect.width, height: rect.height },
      canvasSize: PLANNING_CANVAS_SIZE
    });
    if (nextViewport.zoom === canvasZoomRef.current
      && nextViewport.pan.x === canvasPanRef.current.x && nextViewport.pan.y === canvasPanRef.current.y) return;
    applyPlanningViewport(nextViewport);
  }, [applyPlanningViewport]);

  const handleCanvasWheel = useCallback((event) => {
    const factor = getWheelZoomFactor(event);
    if (factor === 1) return;
    event.preventDefault();
    zoomPlanningCanvas(factor, event);
  }, [zoomPlanningCanvas]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    canvas.addEventListener('wheel', handleCanvasWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleCanvasWheel);
  }, [handleCanvasWheel]);

  useEffect(() => {
    if (!documentMenuOpen) return undefined;
    const closeOnOutsidePress = (event) => {
      if (!documentPickerRef.current?.contains(event.target)) setDocumentMenuOpen(false);
    };
    window.addEventListener('pointerdown', closeOnOutsidePress);
    return () => window.removeEventListener('pointerdown', closeOnOutsidePress);
  }, [documentMenuOpen]);

  useEffect(() => {
    if (!documentMenuOpen) return;
    documentPickerRef.current?.querySelector('[aria-checked="true"]')?.focus();
  }, [documentMenuOpen]);

  useEffect(() => {
    const handleShortcut = (event) => {
      if (document.querySelector('dialog[open]') || event.defaultPrevented || event.isComposing) return;
      const direction = getKeyboardZoomDirection(event);
      const reset = (event.ctrlKey || event.metaKey) && event.key === '0';
      if (!direction && !reset) return;
      event.preventDefault();
      const zoom = canvasZoomRef.current;
      const targetZoom = reset ? DEFAULT_PLANNING_ZOOM : Math.max(MIN_PLANNING_ZOOM, zoom + direction * 0.1);
      zoomPlanningCanvas(targetZoom / zoom);
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [zoomPlanningCanvas]);

  const automaticPosition = (source) => {
    const canvas = canvasRef.current;
    const viewport = canvas.getBoundingClientRect();
    const overview = canvas.querySelector(`.${styles.planOverview}`)?.getBoundingClientRect();
    const { x, y, pan } = findServicePlacement(nodes, viewport, canvasZoom, canvasPan, source, overview);
    if (pan.x !== canvasPan.x || pan.y !== canvasPan.y) setCanvasPan(pan);
    return { x, y };
  };

  const placeService = (service, dropPoint) => {
    if (serviceLimitReached) return;
    if (snap && dropPoint) dropPoint = { x: Math.round(dropPoint.x / 20) * 20, y: Math.round(dropPoint.y / 20) * 20 };
    const point = dropPoint ? {
      x: Math.max(18, Math.min(PLANNING_CANVAS_SIZE - DEFAULT_PLANNING_NODE_WIDTH - 18, dropPoint.x)),
      y: Math.max(18, Math.min(PLANNING_CANVAS_SIZE - DEFAULT_PLANNING_NODE_HEIGHT - 18, dropPoint.y))
    } : automaticPosition();
    const id = `${service.key}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const node = {
      id,
      serviceKey: service.key,
      ...point,
      width: DEFAULT_PLANNING_NODE_WIDTH,
      height: DEFAULT_PLANNING_NODE_HEIGHT,
      name: service.name
    };
    setDetailsHidden(false);
    pendingRevealIdRef.current = id;
    setNodes((current) => current.length < MAX_PLANNING_NODES ? [...current, node] : current);
    setSelectedId(id);
  };

  const serviceNameInputRef = useRef(null);
  const serviceTypeSelectRef = useRef(null);
  const duplicateSelectedService = () => {
    if (!selectedNode || serviceLimitReached) return;
    const { serviceKey, width, height, name } = selectedNode;
    const suffix = ' (copy)';
    const copy = {
      id: `${serviceKey}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: name.slice(0, MAX_PLANNING_NODE_NAME_LENGTH - suffix.length).trimEnd() + suffix,
      serviceKey,
      width,
      height,
      ...(selectedNode.note ? { note: selectedNode.note } : {}),
      ...automaticPosition(selectedNode)
    };
    pendingRevealIdRef.current = copy.id;
    setNodes(current => current.length < MAX_PLANNING_NODES ? [...current, copy] : current);
    setSelectedId(copy.id);
    window.requestAnimationFrame(() => {
      serviceNameInputRef.current?.focus();
      serviceNameInputRef.current?.select();
    });
    setCanvasTool('select');
    setConnectionSourceId(null);
    setConnectionDrag(null);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    const key = event.dataTransfer.getData('application/aws-service');
    const service = PLANNING_SERVICES.find((item) => item.key === key);
    const rect = canvasRef.current?.getBoundingClientRect();
    if (service && rect) placeService(service, {
      x: (event.clientX - rect.left - displayPan.x) / canvasZoom - (DEFAULT_PLANNING_NODE_WIDTH / 2),
      y: (event.clientY - rect.top - displayPan.y) / canvasZoom - (DEFAULT_PLANNING_NODE_HEIGHT / 2)
    });
  };

  const addConnection = (sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId || connectionLimitReached) return;
    const id = window.crypto?.randomUUID?.() || `connection-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setEdges((current) => current.length >= MAX_PLANNING_EDGES || current.some((edge) => edge.source === sourceId && edge.target === targetId)
      ? current
      : [...current, { id, source: sourceId, target: targetId }]);
    setSelectedId(sourceId);
  };

  const canvasPointFromClient = (clientX, clientY) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: (clientX - rect.left - canvasPanRef.current.x) / canvasZoomRef.current,
      y: (clientY - rect.top - canvasPanRef.current.y) / canvasZoomRef.current
    };
  };

  const connectionNodeAt = (clientX, clientY) => {
    const element = document.elementFromPoint(clientX, clientY)?.closest('[data-planning-node-id]');
    return element && canvasRef.current?.contains(element) ? element.dataset.planningNodeId : null;
  };

  const activateNode = (nodeId, additive = false) => {
    if (canvasTool === 'select') {
      setDetailsHidden(false);
      if (additive) {
        const next = new Set(selection);
        if (next.has(nodeId)) next.delete(nodeId);
        else next.add(nodeId);
        setSelection(next);
      } else setSelectedId(nodeId);
      return;
    }
    if (connectionSource && connectionSource.id !== nodeId) {
      addConnection(connectionSource.id, nodeId);
      setConnectionSourceId(null);
    } else {
      setSelectedId(nodeId);
      setConnectionSourceId(connectionSource ? null : nodeId);
    }
  };

  const handleNodeKeyDown = (event, node) => {
    if (event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) activateNode(node.id, event.shiftKey || event.ctrlKey || event.metaKey);
  };

  const beginConnectionDrag = (event, node) => {
    event.preventDefault();
    event.stopPropagation();
    if (!event.isPrimary || connectionDrag) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setConnectionDrag({
      sourceId: node.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY
    });
  };

  const moveConnectionDrag = (event) => {
    if (!connectionDrag || connectionDrag.pointerId !== event.pointerId) return;
    const { clientX, clientY } = event;
    if (!connectionDrag.point && Math.hypot(clientX - connectionDrag.startX, clientY - connectionDrag.startY) < 6) return;
    const targetId = connectionNodeAt(clientX, clientY);
    setConnectionDrag({
      ...connectionDrag,
      point: canvasPointFromClient(clientX, clientY),
      targetId: targetId === connectionDrag.sourceId ? null : targetId
    });
  };

  const endConnectionDrag = (event, cancelled = false) => {
    if (!connectionDrag || connectionDrag.pointerId !== event.pointerId) return;
    setConnectionDrag(null);
    if (cancelled) return;
    const { sourceId, point, startX, startY } = connectionDrag;
    const { clientX, clientY } = event;
    const targetId = connectionNodeAt(clientX, clientY);
    if (!point && targetId === sourceId && Math.hypot(clientX - startX, clientY - startY) < 6) {
      event.target.closest('[data-planning-node-id]')?.querySelector('button')?.focus({ preventScroll: true });
      activateNode(sourceId);
    } else {
      setConnectionSourceId(null);
      addConnection(sourceId, targetId);
    }
  };

  const commitInspectorInput = () => {
    const input = document.activeElement;
    if ((input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) && planningInspectorRef.current?.contains(input)) input.blur();
  };

  const beginDrag = (event, node) => {
    if (event.button !== 0) return;
    commitInspectorInput();
    if (canvasTool === 'draw') {
      beginConnectionDrag(event, node);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    nodeInteractionRef.current = {
      type: 'drag',
      id: node.id,
      ids: selection.has(node.id) ? selection : new Set([node.id]),
      bounds: boundsOf(selection.has(node.id) ? selectedNodes : [node]),
      anchor: node,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: node.x,
      startY: node.y,
      startWidth: node.width || DEFAULT_PLANNING_NODE_WIDTH,
      startHeight: node.height || DEFAULT_PLANNING_NODE_HEIGHT,
      paletteBounds: paletteRef.current?.getBoundingClientRect(),
      latest: null,
      frame: null
    };
    // Hand keyboard movement to the card even when a field had focus.
    // The pointer is already over it, so skip the keyboard reveal pan.
    event.currentTarget.focus({ preventScroll: true });
    groupMoved.current = false;
    setDraggingId(node.id);
  };

  const beginNodeResize = (event, node) => {
    if (event.button !== 0) return;
    if (canvasTool === 'draw') { event.stopPropagation(); return; }
    commitInspectorInput();
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    nodeInteractionRef.current = {
      type: 'resize',
      id: node.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: node.x,
      startY: node.y,
      startWidth: node.width || DEFAULT_PLANNING_NODE_WIDTH,
      startHeight: node.height || DEFAULT_PLANNING_NODE_HEIGHT,
      latest: null,
      frame: null
    };
    setSelectedId(node.id);
  };

  const moveNode = (event) => {
    const interaction = nodeInteractionRef.current;
    if (!interaction || !canvasRef.current) return;
    const paletteBounds = interaction.paletteBounds;
    const overRemovalZone = interaction.type === 'drag' && Boolean(paletteBounds && event.clientX >= paletteBounds.left && event.clientX <= paletteBounds.right && event.clientY >= paletteBounds.top && event.clientY <= paletteBounds.bottom);
    setRemovalHover((current) => current === overRemovalZone ? current : overRemovalZone);
    if (!interaction.latest && Math.hypot(event.clientX - interaction.startClientX, event.clientY - interaction.startClientY) < 3) return;
    const deltaX = (event.clientX - interaction.startClientX) / canvasZoomRef.current;
    const deltaY = (event.clientY - interaction.startClientY) / canvasZoomRef.current;
    const preview = interaction.type === 'resize' ? {
      id: interaction.id,
      width: Math.max(MIN_PLANNING_NODE_WIDTH, Math.min(PLANNING_CANVAS_SIZE - interaction.startX - 10, interaction.startWidth + deltaX)),
      height: Math.max(MIN_PLANNING_NODE_HEIGHT, Math.min(PLANNING_CANVAS_SIZE - interaction.startY - 10, interaction.startHeight + deltaY))
    } : {
      id: interaction.id,
      ids: interaction.ids,
      ...translation(interaction.bounds, deltaX, deltaY, snap ? interaction.anchor : null)
    };
    interaction.latest = preview;
    if (interaction.frame == null) interaction.frame = window.requestAnimationFrame(() => {
      interaction.frame = null;
      if (nodeInteractionRef.current === interaction) setNodePreview(interaction.latest);
    });
  };

  const endNodeInteraction = (event, cancelled = false) => {
    const interaction = nodeInteractionRef.current;
    if (!interaction) return;
    if (interaction.frame != null) window.cancelAnimationFrame(interaction.frame);
    const paletteBounds = interaction.paletteBounds;
    const droppedInPalette = !cancelled && interaction.type === 'drag' && event && paletteBounds && event.clientX >= paletteBounds.left && event.clientX <= paletteBounds.right && event.clientY >= paletteBounds.top && event.clientY <= paletteBounds.bottom;
    if (droppedInPalette) {
      removeSelection(interaction.ids);
    } else if (!cancelled && interaction.latest) {
      const preview = interaction.latest;
      if (interaction.type === 'drag' && (preview.dx || preview.dy)) {
        groupMoved.current = true;
        setSelection(interaction.ids);
        setNodes(current => translateSelection(current, interaction.ids, preview));
      } else if (interaction.type === 'resize') {
        setNodes(current => current.map(node => node.id === interaction.id ? { ...node, ...preview } : node));
      }
    }
    nodeInteractionRef.current = null;
    setNodePreview(null);
    setRemovalHover(false);
    setDraggingId(null);
  };

  const beginCanvasPan = (event) => {
    if (event.button !== 0 || event.target.closest('[data-planning-node]')) return;
    commitInspectorInput();
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    canvasPanInteractionRef.current = {
      selecting: event.shiftKey && canvasTool === 'select' && nodes.length > 0,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: canvasPanRef.current.x,
      startY: canvasPanRef.current.y,
      bounds: canvasRef.current?.getBoundingClientRect(),
      latest: null,
      frame: null
    };
    canvasPanDidMoveRef.current = false;
    setIsCanvasPanning(!canvasPanInteractionRef.current.selecting);
  };

  const moveCanvasPan = (event) => {
    const interaction = canvasPanInteractionRef.current;
    const rect = interaction?.bounds;
    if (!interaction || !rect) return;
    const minX = Math.min(0, rect.width - PLANNING_CANVAS_SIZE * canvasZoomRef.current);
    const minY = Math.min(0, rect.height - PLANNING_CANVAS_SIZE * canvasZoomRef.current);
    if (Math.abs(event.clientX - interaction.startClientX) > 2 || Math.abs(event.clientY - interaction.startClientY) > 2) canvasPanDidMoveRef.current = true;
    if (interaction.selecting) {
      interaction.latest = {
        left: Math.min(event.clientX, interaction.startClientX) - rect.left,
        top: Math.min(event.clientY, interaction.startClientY) - rect.top,
        width: Math.abs(event.clientX - interaction.startClientX),
        height: Math.abs(event.clientY - interaction.startClientY)
      };
      if (interaction.frame == null) interaction.frame = window.requestAnimationFrame(() => {
        interaction.frame = null;
        if (canvasPanInteractionRef.current === interaction) setSelectionBox(interaction.latest);
      });
      return;
    }
    interaction.latest = {
      x: Math.min(0, Math.max(minX, interaction.startX + event.clientX - interaction.startClientX)),
      y: Math.min(0, Math.max(minY, interaction.startY + event.clientY - interaction.startClientY))
    };
    canvasPanRef.current = interaction.latest;
    if (interaction.frame == null) interaction.frame = window.requestAnimationFrame(() => {
      interaction.frame = null;
      if (canvasPanInteractionRef.current === interaction) setPanPreview(interaction.latest);
    });
  };

  const endCanvasPan = (cancelled = false) => {
    const interaction = canvasPanInteractionRef.current;
    if (!interaction) return;
    if (interaction.frame != null) window.cancelAnimationFrame(interaction.frame);
    if (interaction.selecting) {
      if (!cancelled && interaction.latest && canvasPanDidMoveRef.current) {
        const hits = boxSelection(nodes, interaction.latest, canvasZoom, canvasPan);
        setSelection(hits);
        if (hits.size) setDetailsHidden(false);
      }
      setSelectionBox(null);
    } else if (!cancelled && interaction.latest && (interaction.latest.x !== interaction.startX || interaction.latest.y !== interaction.startY)) setCanvasPan(interaction.latest);
    else canvasPanRef.current = canvasPan;
    canvasPanInteractionRef.current = null;
    setPanPreview(null);
    setIsCanvasPanning(false);
  };

  const handleCanvasClick = () => {
    if (canvasPanDidMoveRef.current) {
      canvasPanDidMoveRef.current = false;
      return;
    }
    setSelectedId(null);
    setConnectionSourceId(null);
  };

  const resizeSelectedNodeByKeyboard = (event, node) => {
    const step = event.shiftKey ? 24 : 8;
    const changes = {
      ArrowRight: [step, 0],
      ArrowLeft: [-step, 0],
      ArrowDown: [0, step],
      ArrowUp: [0, -step]
    };
    if (!changes[event.key]) return;
    event.preventDefault();
    event.stopPropagation();
    const [widthDelta, heightDelta] = changes[event.key];
    setNodes((current) => current.map((item) => item.id === node.id ? {
      ...item,
      width: Math.max(MIN_PLANNING_NODE_WIDTH, Math.min(PLANNING_CANVAS_SIZE - item.x - 10, (item.width || DEFAULT_PLANNING_NODE_WIDTH) + widthDelta)),
      height: Math.max(MIN_PLANNING_NODE_HEIGHT, Math.min(PLANNING_CANVAS_SIZE - item.y - 10, (item.height || DEFAULT_PLANNING_NODE_HEIGHT) + heightDelta))
    } : item));
  };

  const beginPaletteResize = (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    paletteResizeRef.current = { startClientX: event.clientX, startWidth: paletteWidth };
  };

  const movePaletteResize = (event) => {
    if (!paletteResizeRef.current) return;
    setPaletteWidth(Math.max(190, Math.min(420, paletteResizeRef.current.startWidth + event.clientX - paletteResizeRef.current.startClientX)));
  };

  const endPaletteResize = () => {
    paletteResizeRef.current = null;
  };

  const resizePaletteByKeyboard = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.shiftKey ? 40 : 16;
    setPaletteWidth((current) => Math.max(190, Math.min(420, current + (event.key === 'ArrowRight' ? step : -step))));
  };

  const renameNode = (id, name, options) => {
    setNodes((current) => current.map((node) => node.id === id ? { ...node, name } : node), options);
  };

  const changeSelectedNodeService = (serviceKey) => {
    const changeService = (node) => changePlanningNodeService(node, serviceKey, planningServiceByKey);
    if (changeService(selectedNode) === selectedNode) return;
    setNodes((current) => current.map((node) => node.id === selectedId ? changeService(node) : node));
  };

  const removeSelection = useCallback(ids => {
    setNodes(current => current.filter(node => !ids.has(node.id)));
    setEdges(current => current.filter(edge => !ids.has(edge.source) && !ids.has(edge.target)));
    setSelectedId(null);
    setConnectionSourceId(null);
    setConnectionDrag(null);
  }, [setEdges, setNodes, setSelectedId]);

  function copyServices() {
    const copied = selectionSnapshot(nodes, edges, selection);
    if (!copied.nodes.length) return;
    setClipboard(copied);
    setCopyNotice(`Copied ${copied.nodes.length} ${copied.nodes.length === 1 ? 'service' : 'services'}. Paste in any plan with Ctrl+V.`);
  }

  function insertServices(duplicate) {
    const freshId = () => window.crypto?.randomUUID?.() || `copy-${Date.now()}-${Math.random()}`;
    const result = duplicate
      ? copySelection(nodes, edges, selection, freshId)
      : pasteSelection(nodes, edges, clipboard, freshId);
    if (!result) return;
    if (result.error) { setEditorIssue(result.error); return; }
    setEditorIssue('');
    setCopyNotice('');
    setDetailsHidden(false);
    setCanvasTool('select');
    setConnectionSourceId(null);
    setConnectionDrag(null);
    setNodes([...nodes, ...result.copies]);
    setEdges([...edges, ...result.links]);
    setSelection(new Set(result.copies.map(node => node.id)));
    pendingFit.current = true;
  }

  function lineUp(row) {
    const placed = rowOrColumn(nodes, selection, row);
    if (!placed) { setEditorIssue('The selected services are too large to fit in one line.'); return; }
    setEditorIssue('');
    pendingFit.current = true;
    setNodes(placed);
  }

  function editConnection(event, edge) {
    if (canvasTool !== 'select' || event.shiftKey) return;
    event.stopPropagation();
    setDetailsHidden(false);
    setSelectedId(edge.source);
    // The inspector fields are mounted after selecting the source. Resolve
    // by data value since an imported edge ID need not be a CSS identifier.
    window.requestAnimationFrame(() => {
      const fields = planningInspectorRef.current?.querySelectorAll('input[data-connection-id]');
      const input = Array.from(fields || []).find(field => field.dataset.connectionId === edge.id);
      input?.focus({ preventScroll: true });
      input?.select();
      input?.scrollIntoView({ block: 'nearest' });
    });
  }

  const removeEdge = useCallback((edgeId) => {
    setEdges((current) => current.filter((edge) => edge.id !== edgeId));
  }, [setEdges]);

  const updateConnectionLabel = useCallback((edgeId, label) => {
    setEdges((current) => updatePlanningConnectionLabel(current, edgeId, label));
  }, [setEdges]);

  useEffect(() => {
    const handlePlanningShortcut = (event) => {
      if (terraformReview || templatesOpen || document.querySelector('dialog[open]')) return;
      if (comparisonDialogRef.current?.open) return;
      const target = event.target;
      const isDocumentMenuItem = target instanceof HTMLElement && target.closest('[role="menuitemradio"]');
      const isUndoRedoShortcut = (event.ctrlKey || event.metaKey)
        && ['z', 'y'].includes(event.key.toLowerCase());
      if (isDocumentMenuItem && !isUndoRedoShortcut) return;
      if (event.key === 'Escape' && canvasTool === 'draw') {
        setCanvasTool('select');
        setConnectionDrag(null);
        setConnectionSourceId(null);
        return;
      }
      const isEditing = target instanceof HTMLElement
        && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
      if (isEditing && !(target === serviceTypeSelectRef.current && isUndoRedoShortcut)) return;

      const modifier = event.ctrlKey || event.metaKey;
      if (!modifier && !event.altKey && !event.defaultPrevented && !event.isComposing
          && !nodeInteractionRef.current && !canvasPanInteractionRef.current && !connectionDrag) {
        const key = event.key.toLowerCase();
        if (key === 'v' || (key === 'c' && !connectionLimitReached)) {
          event.preventDefault();
          setCanvasTool(key === 'v' ? 'select' : 'draw');
          setConnectionSourceId(null);
          return;
        }
        if (key === '0' && nodes.length) {
          event.preventDefault();
          fitArchitecture();
          return;
        }
      }
      if (modifier && event.key.toLowerCase() === 'o' && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        if (!event.repeat) importInputRef.current?.click();
        return;
      }
      if (modifier && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (modifier && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (event.defaultPrevented || event.isComposing || canvasTool !== 'select' || nodeInteractionRef.current) return;
      if (modifier && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'v' && clipboard) {
        event.preventDefault();
        if (!event.repeat) insertServices(false);
        return;
      }
      if (modifier && event.key.toLowerCase() === 'a' && nodes.length) {
        event.preventDefault();
        setSelection(new Set(nodes.map(node => node.id)));
        setDetailsHidden(false);
      }
      if (event.key === 'Escape') {
        if (canvasPanInteractionRef.current?.selecting) endCanvasPan(true);
        else setSelectedId(null);
      }
      if (!selectedNodes.length) return;
      if (modifier && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'c' && !window.getSelection()?.toString()) {
        event.preventDefault();
        if (!event.repeat) copyServices();
        return;
      }
      if (modifier && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        if (selectedId) duplicateSelectedService();
        else insertServices(true);
      }
      if (!modifier && (event.key === 'Delete' || event.key === 'Backspace')) {
        event.preventDefault();
        removeSelection(selection);
      }
      const direction = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
      if (direction && !modifier && !event.altKey && (!target.closest('button, summary, [role="separator"]') || target.closest('[data-planning-node] button'))) {
        event.preventDefault();
        const step = event.shiftKey ? 20 : 1;
        const delta = translation(boundsOf(selectedNodes), direction[0] * step, direction[1] * step);
        if (delta.dx || delta.dy) {
          pendingRevealIdRef.current = selectedNodes[0].id;
          setNodes(current => translateSelection(current, selection, delta), { coalesce: event.repeat });
        }
      }
    };
    window.addEventListener('keydown', handlePlanningShortcut);
    return () => window.removeEventListener('keydown', handlePlanningShortcut);
  });

  const renderServiceIcon = key => <PlanningServiceIcon service={planningServiceByKey.get(key)} small />;
  return <>
    {templatesOpen ? <ArchitectureTemplates
      renderServiceIcon={renderServiceIcon}
      onCreate={createFromTemplate}
      onClose={(created) => {
        setTemplatesOpen(false);
        (created ? architectureNameRef.current : templateTriggerRef.current)?.focus({ preventScroll: true });
      }}
    /> : null}
    {comparisonOpen ? <ArchitectureComparison
      dialogRef={comparisonDialogRef}
      current={planningDocument}
      summaries={librarySummaries}
      readSavedArchitecture={readSavedArchitecture}
      serviceCatalog={planningServiceByKey}
      onClose={(nodeId) => {
        setComparisonOpen(false);
        const node = nodes.find(({ id }) => id === nodeId);
        if (node) {
          canvasRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          focusPlanningNode(node);
        } else {
          fileActionsTriggerRef.current?.focus();
        }
      }}
    /> : null}
    <div className={styles.planningToolbar}>
      <div className={styles.workspaceHeading}><h1>Architecture planner</h1></div>
      <div className={styles.planningActions}>
        <div className={`${styles.documentPicker} ${documentMenuOpen ? styles.documentPickerOpen : ''}`} ref={documentPickerRef}>
          <button
            className={styles.documentPickerTrigger}
            type="button"
            ref={documentPickerTriggerRef}
            aria-description={`Current architecture ${selectedArchitecture.name}`}
            aria-expanded={documentMenuOpen}
            aria-haspopup="menu"
            aria-controls={documentMenuOpen ? 'architecture-menu' : undefined}
            title={`${selectedArchitecture.name} · ${selectedArchitecture.nodeCount} service${selectedArchitecture.nodeCount === 1 ? '' : 's'}`}
            onClick={() => setDocumentMenuOpen((open) => !open)}
            onKeyDown={(event) => {
              if (!documentMenuOpen && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
                event.preventDefault();
                setDocumentMenuOpen(true);
              }
            }}
          >
            <span className={styles.documentPickerGlyph}><Icon name="layers" size={15} /></span>
            <span className={styles.documentPickerName}>Architectures</span>
            <span className={styles.documentPickerCount}>{selectedArchitecture.nodeCount} service{selectedArchitecture.nodeCount === 1 ? '' : 's'}</span>
            <Icon name="chevronDown" size={15} />
          </button>
          {documentMenuOpen ? <div
            className={styles.documentMenu}
            id="architecture-menu"
            role="menu"
            aria-label="Saved architectures"
            onKeyDown={handleDocumentMenuKeyDown}
          >
            <div className={styles.documentMenuHeader} role="presentation"><span>Saved architectures</span><small>{libraryOptions.length}</small></div>
            <div className={styles.documentMenuList} role="group" aria-label="Architecture choices">
              {getArchitecturePickerRows(libraryOptions).map(({ id, name, serviceCount, connectionCount, editedAtLabel, idLabel }) => {
                const isCurrent = id === planningDocument.id;
                const services = `${serviceCount} service${serviceCount === 1 ? '' : 's'}`;
                const connections = `${connectionCount} connection${connectionCount === 1 ? '' : 's'}`;
                const cues = [editedAtLabel && `Edited ${editedAtLabel}`, idLabel && `ID ${idLabel}`].filter(Boolean);
                const accessibleName = [name, services, connections, ...cues, isCurrent && 'current architecture'].filter(Boolean).join(', ');
                return <button
                  key={id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isCurrent}
                  aria-label={accessibleName}
                  className={`${styles.documentMenuOption} ${isCurrent ? styles.documentMenuOptionCurrent : ''}`}
                  title={name}
                  onClick={() => {
                    openArchitecture(id);
                    setDocumentMenuOpen(false);
                    documentPickerTriggerRef.current?.focus();
                  }}
                >
                  <span className={styles.documentMenuOptionGlyph}><Icon name="layers" size={16} /></span>
                  <span className={styles.documentMenuOptionText}>
                    <strong>{name}</strong>
                    <small>{services} <i>·</i> {connections}</small>
                    {cues.length > 0 ? <small className={styles.documentMenuOptionCue}>{cues.join(' · ')}</small> : null}
                  </span>
                  <span className={styles.documentMenuOptionCheck} aria-hidden="true">{isCurrent ? <Icon name="check" size={15} /> : null}</span>
                </button>;
              })}
            </div>
          </div> : null}
        </div>
        <details
          className={styles.fileActions}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && event.currentTarget.open) {
              event.currentTarget.open = false;
              event.currentTarget.querySelector('summary').focus();
            }
          }}
        >
          <summary ref={fileActionsTriggerRef}>File <Icon name="chevronDown" size={14} /></summary>
          <div onClick={(event) => {
            const menu = event.currentTarget.parentElement;
            menu.open = false;
            menu.querySelector('summary').focus();
          }}>
            <button className={styles.quietBtn} type="button" aria-haspopup="dialog" onClick={() => {
              templateTriggerRef.current = fileActionsTriggerRef.current;
              setTemplatesOpen(true);
            }}><Icon name="grid" size={15} /> New from template</button>
            <button className={styles.quietBtn} type="button" onClick={() => importInputRef.current?.click()}><Icon name="upload" size={15} /> Import JSON</button>
            {clipboard && <button className={styles.quietBtn} type="button" onClick={() => insertServices(false)}
              title="Paste into this architecture (Ctrl+V)" aria-keyshortcuts="Control+v Meta+v"><Icon name="copy" size={15}/> Paste {clipboard.nodes.length} {clipboard.nodes.length === 1 ? 'service' : 'services'}</button>}
            <button className={styles.quietBtn} type="button" onClick={exportArchitecture}><Icon name="download" size={15} /> Export JSON</button>
            <button className={styles.quietBtn} type="button" disabled={exporting || !nodes.length} onClick={() => exportPlan('png')}><Icon name="download" size={15} /> Export PNG</button>
            <button className={styles.quietBtn} type="button" disabled={exporting || !nodes.length} onClick={() => exportPlan('svg')}><Icon name="download" size={15} /> Export SVG</button>
            <button className={styles.quietBtn} type="button" disabled={exporting} onClick={() => exportPlan('md')}><Icon name="note" size={15} /> Export Markdown</button>
            <button className={styles.quietBtn} type="button" disabled={exporting || !nodes.length} onClick={() => exportPlan('mmd')}><Icon name="code" size={15} /> Export Mermaid</button>
            <button className={styles.quietBtn} type="button" onClick={duplicateArchitecture}><Icon name="layers" size={15} /> Duplicate architecture</button>
            <button className={styles.quietBtn} type="button" aria-haspopup="dialog" onClick={() => setComparisonOpen(true)}><Icon name="list" size={15} /> Compare architecture</button>
            <button className={`${styles.quietBtn} ${styles.deleteArchitectureAction}`} type="button" onClick={() => deleteArchitecture(planningDocument.id)}><Icon name="trash" size={14} /> Delete architecture</button>
          </div>
        </details>
        <input ref={importInputRef} hidden type="file" accept=".json,.awsome.json,.graphivo.json,application/json" onChange={handleImportFile} tabIndex={-1} />
        <div className={styles.actionSet} role="group" aria-label="Edit architecture">
          <button className={styles.quietBtn} type="button" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)"><Icon name="undo" size={15} /> Undo</button>
          <button className={styles.quietBtn} type="button" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)"><Icon name="redo" size={15} /> Redo</button>
        </div>
        <button className={styles.primaryBtn} type="button" onClick={createNewArchitecture}><Icon name="plus" size={16} /> New architecture</button>
      </div>
    </div>
    {editorIssue && <div role="alert" className={styles.errorBanner}>
      <p>{editorIssue}</p><button type="button" className={styles.closeButton} onClick={() => setEditorIssue('')} aria-label="Dismiss message"><Icon name="close"/></button>
    </div>}
    {feedback && !routineSaveFeedback ? <div className={`${styles.planningFeedback} ${styles[`planningFeedback${feedback.type.charAt(0).toUpperCase()}${feedback.type.slice(1)}`]}`} role={feedback.type === 'error' ? 'alert' : 'status'}><Icon name={feedback.type === 'error' ? 'info' : 'layers'} size={14} /><span>{feedback.text}</span>
      <button type="button" aria-label="Dismiss planner notification" onClick={dismissFeedback}><Icon name="close" size={15}/></button>
    </div> : null}
    {terraformReview ? <TerraformPlanReview review={terraformReview} onFinish={importGraph => {
      const error = finishTerraformReview(importGraph);
      if (importGraph && !error) pendingFit.current = true;
      return error;
    }}
      onClose={() => fileActionsTriggerRef.current?.focus()} /> : null}
    <div className={styles.planningLayout} data-palette-hidden={paletteHidden} style={{ '--palette-width': `${paletteWidth}px` }}>
      {!paletteHidden && <aside ref={paletteRef} className={`${styles.servicePalette} ${removalHover ? styles.servicePaletteRemovalTarget : ''}`} aria-label="AWS service palette">
        {removalHover ? <div className={styles.removalDropHint}>Release to remove from diagram</div> : null}
        <div className={styles.paletteHeader}><h2>Service library</h2><span className={styles.libraryCount} title={`${PLANNING_SERVICES.length} AWS services`}>{PLANNING_SERVICES.length}</span></div>
        <label className={styles.searchBox}><Icon name="search" size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search services" aria-label="Search AWS services" /></label>
        <label className={styles.categoryPicker}>
          <span>Service category</span>
          <select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}>
            <option value="Favorites">Favorites ({favorites.size})</option>
            {categories.map((category) => <option key={category} value={category}>{category === 'All' ? 'All services' : category}</option>)}
          </select>
        </label>
        {serviceLimitReached ? <p className={styles.serviceLimitNotice} role="status">Service limit reached. Remove a service to add another.</p> : null}
        <div className={styles.serviceList}>
          {availableServices.map((service) => <div key={service.key} className={styles.paletteItem}>
            <button type="button" className={styles.serviceCard} title={'Add ' + service.name}
            disabled={serviceLimitReached} draggable={!serviceLimitReached} onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'copy';
              event.dataTransfer.setData('application/aws-service', service.key);
            }} onClick={() => placeService(service)}><PlanningServiceIcon service={service} small /><span><strong>{service.name}</strong><small>{service.category}</small></span></button>
            <button type="button" title={favorites.has(service.key) ? 'Remove from favorites' : 'Add to favorites'}
              aria-label={'Favorite ' + service.name} aria-pressed={favorites.has(service.key)}
              onClick={() => toggleFavorite(service.key)}><Icon name="star" size={15}/></button>
          </div>)}
          {!availableServices.length ? <div className={styles.serviceListEmpty}>
            <p role="status">{selectedCategory === 'Favorites' && !favorites.size ? 'Star services to add them to your favorites.' : 'No matching services.'}</p>
            <button className={styles.secondaryBtn} type="button" onClick={() => {
              setSearch('');
              setSelectedCategory('All');
              paletteRef.current?.querySelector('input')?.focus();
            }}>Clear service filters</button>
          </div> : null}
        </div>
        <div
          className={styles.paletteResizeHandle}
          role="separator"
          aria-label="Resize AWS service library"
          aria-orientation="vertical"
          aria-valuemin="190"
          aria-valuemax="420"
          aria-valuenow={Math.round(paletteWidth)}
          tabIndex={0}
          onPointerDown={beginPaletteResize}
          onPointerMove={movePaletteResize}
          onPointerUp={endPaletteResize}
          onPointerCancel={endPaletteResize}
          onKeyDown={resizePaletteByKeyboard}
          title="Drag left or right to resize the service library"
        ><Icon name="resizeHorizontal" size={15} /></div>
      </aside>}
      <section className={styles.planningCanvasPanel} aria-label="AWS architecture canvas">
        <div className={styles.planningCanvasTop}>
          <div className={styles.canvasTitle}>
            <button type="button" className={styles.panelToggle} aria-label="Toggle service library" title="Toggle service library"
              aria-pressed={!paletteHidden} onClick={() => setPaletteHidden(!paletteHidden)}><Icon name="panel" size={17}/></button>
            <input ref={architectureNameRef} aria-label="Architecture name" title="Rename architecture" maxLength={120} value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} onBlur={commitDocumentName} onKeyDown={handleDocumentNameKeyDown} />
            <small data-save-error={!autoSaving && Boolean(saveIssue)}>{autoSaving ? 'Saving…' : saveIssue || (lastSavedAt ? 'Saved locally' : 'Draft')}</small>
          </div>
          <div className={styles.canvasMeta}>
            <div className={styles.planningToolSwitch} role="group" aria-label="Canvas tools">
              <button type="button" aria-pressed={canvasTool === 'select'} className={canvasTool === 'select' ? styles.planningToolActive : ''} onClick={() => {
                setCanvasTool('select');
                setConnectionDrag(null);
                setConnectionSourceId(null);
              }} title="Select and move services (V)" aria-label="Select" aria-keyshortcuts="V"><Icon name="cursor" size={15} /><span>Select</span></button>
              <button type="button" aria-pressed={canvasTool === 'draw'} className={canvasTool === 'draw' ? styles.planningToolActive : ''}
                disabled={connectionLimitReached} title="Connect services (C)" aria-label="Connect" aria-keyshortcuts="C" onClick={() => setCanvasTool('draw')}><Icon name="pen" size={15} /><span>Connect</span></button>
            </div>
            {!!nodes.length && <LayoutMenu onArrange={arrangePlan} className={styles.secondaryBtn}
              labels={showLabels} onToggleLabels={() => setShowLabels(!showLabels)}/>}
            <div className={styles.planningZoom}>
              <button className={styles.secondaryBtn} type="button" disabled={!nodes.length} onClick={fitArchitecture}
                aria-label="Fit architecture to view" title="Fit architecture to view (0)" aria-keyshortcuts="0"><Icon name="fit" size={15} /><span>Fit</span></button>

            </div>
            <PlanningFinder key={planningDocument.id} nodes={nodes} edges={edges} onChoose={focusPlanningNode} />
            {!!nodes.length && <button type="button" className={styles.panelToggle} aria-label="Toggle architecture details"
              aria-pressed={!detailsHidden} title="Toggle architecture details" onClick={() => setDetailsHidden(!detailsHidden)}>
              <Icon name="panel" size={17}/>
            </button>}
          </div>
        </div>
        <div className={`${styles.planningCanvas} ${isCanvasPanning ? styles.planningCanvasPanning : ''} ${canvasTool === 'draw' ? styles.planningCanvasDrawing : ''}`} ref={canvasRef} onPointerDown={beginCanvasPan} onDragOver={(event) => event.preventDefault()} onDrop={handleDrop} onPointerMove={(event) => { moveCanvasPan(event); moveNode(event); moveConnectionDrag(event); }} onPointerUp={(event) => { endCanvasPan(); endNodeInteraction(event); endConnectionDrag(event); }} onPointerCancel={(event) => { endCanvasPan(true); endNodeInteraction(event, true); endConnectionDrag(event, true); }} onLostPointerCapture={(event) => endConnectionDrag(event, true)} onClick={handleCanvasClick}>
          <div className={styles.planningCanvasSurface} style={{ '--canvas-zoom': canvasZoom, '--canvas-pan-x': `${displayPan.x}px`, '--canvas-pan-y': `${displayPan.y}px` }}>
          <div className={styles.canvasGrid} />
          {edges.length || previewConnection ? <svg className={styles.connectionLayer} aria-hidden="true">
            <defs><marker id="planning-arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" /></marker><marker id="planning-preview-arrow" className={styles.previewMarker} viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" /></marker></defs>
            {edges.map((edge) => {
              const source = displayNodeById.get(edge.source);
              const target = displayNodeById.get(edge.target);
              if (!source || !target) return null;
              const { x1, y1, x2, y2, labelX, labelY } = edgeEndpoints(source, target, connectionLanes.get(edge.id));
              const captionWidth = Math.min(DEFAULT_PLANNING_NODE_WIDTH,
                source.width, target.width, Math.abs(y1 - y2) > 50 ? 160 : Math.max(32, Math.abs(x2 - x1) - 6));
              return <g key={edge.id} className={canvasTool === 'select' ? styles.editableConnection : undefined}
                onPointerDown={event => {
                  if (canvasTool !== 'select' || event.shiftKey) return;
                  event.stopPropagation();
                  commitInspectorInput();
                }}
                onClick={event => editConnection(event, edge)}>
                <title>{source.name} → {target.name}{edge.label ? ' · ' + edge.label : ''}</title>
                <line x1={x1} y1={y1} x2={x2} y2={y2} />
                <path data-planning-connection={edge.id} d={`M${x1} ${y1} L${x2} ${y2}`} fill="none" stroke="transparent" strokeWidth="14"/>
                {showLabels && edge.label ? <foreignObject x={labelX - captionWidth / 2}
                  y={labelY - 14} width={captionWidth} height={18}>
                  <div className={styles.connectionCaption} title={edge.label}>{edge.label}</div>
                </foreignObject> : null}
              </g>;
            })}
            {previewConnection ? <line className={styles.connectionPreview} {...previewConnection} /> : null}
          </svg> : null}
          {displayNodes.map((node) => <div
            key={node.id}
            data-planning-node="true"
            data-planning-node-id={node.id}
            className={`${styles.planningNode} ${selection.has(node.id) ? styles.planningNodeSelected : ''} ${(connectionDrag?.point ? connectionDrag.sourceId : connectionSourceId) === node.id ? styles.planningNodeSource : ''} ${connectionDrag?.targetId === node.id ? styles.planningNodeTarget : ''} ${draggingId === node.id ? styles.planningNodeDragging : ''}`}
            style={{ left: node.x, top: node.y, width: node.width || DEFAULT_PLANNING_NODE_WIDTH, height: node.height || DEFAULT_PLANNING_NODE_HEIGHT, ...getPlanningNodeVisualStyle(node) }}
            onFocus={() => { if (!nodeInteractionRef.current) revealPlanningNode(node); }}>
            <button type="button" className={styles.nodeHitArea}
            aria-pressed={selection.has(node.id)} aria-label={`${node.name} architecture node`}
            onPointerDown={(event) => beginDrag(event, node)}
            onClick={(event) => {
              event.stopPropagation();
              if (groupMoved.current && event.detail) { groupMoved.current = false; return; }
              if (canvasTool === 'select' || event.detail === 0) activateNode(node.id, event.shiftKey || event.ctrlKey || event.metaKey);
            }}
            onKeyDown={(event) => handleNodeKeyDown(event, node)}
          >
            <PlanningServiceIcon service={planningServiceByKey.get(node.serviceKey)} /><span className={styles.planningNodeLabel} title={node.name}>{node.name}</span>
            {node.note && <span className={styles.noteMark} title={node.note}><Icon name="note" size={13}/></span>}
            </button>
            <span
              className={styles.nodeResizeHandle}
              role="button"
              tabIndex={0}
              aria-label={`Resize ${node.name}`}
              title="Drag to resize this service box"
              onPointerDown={(event) => beginNodeResize(event, node)}
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => resizeSelectedNodeByKeyboard(event, node)}
            ><Icon name="resizeDiagonal" size={15} /></span>
          </div>)}
          </div>
          {selectionBox && <div className={styles.selectionBox} style={selectionBox} aria-hidden="true"/>}
          {!nodes.length && <PlannerStart renderServiceIcon={renderServiceIcon} onCreate={createFromTemplate}
            onImport={() => importInputRef.current?.click()} onBrowse={event => {
              templateTriggerRef.current = event.currentTarget;
              setTemplatesOpen(true);
            }}/>}
        </div>
        {nodes.length || canvasTool === 'draw' ? <div className={`${styles.connectionHelper} ${canvasTool === 'draw' ? styles.connectionHelperDrawing : ''}`}>
          <div className={styles.planningZoom}>
            <button type="button" className={styles.quietBtn} aria-label="Zoom out" onClick={() => zoomPlanningCanvas(1 / 1.2)} disabled={canvasZoom <= MIN_PLANNING_ZOOM}><Icon name="minus"/></button>
            <span title="Scroll on the canvas to zoom">{Math.round(canvasZoom * 100)}%</span>
            <button type="button" className={styles.quietBtn} aria-label="Zoom in" onClick={() => zoomPlanningCanvas(1.2)} disabled={canvasZoom >= MAX_PLANNING_ZOOM}><Icon name="plus"/></button>
          </div>
          <span role="status">{copyNotice || connectionHint}</span>
          <label><input type="checkbox" checked={snap} onChange={event => setSnap(event.target.checked)}/> Snap to grid</label>
          {nodes.length > 0 && <PlanOverview canvasRef={canvasRef} nodes={displayNodes} selection={selection}
            zoom={canvasZoom} pan={displayPan} onPan={setCanvasPan} />}
        </div> : null}
      </section>
      {nodes.length > 0 && !detailsHidden && <aside ref={planningInspectorRef} className={styles.planningInspector} aria-label="Architecture details">
        {selectedNodes.length > 1 ? <section className={styles.selectionPanel}>
          <div className={styles.inspectorHeader}>
            <h2>{selectedNodes.length} services selected</h2>
            <button type="button" className={styles.closeButton} aria-label="Clear selection" onClick={() => setSelectedId(null)}><Icon name="close"/></button>
          </div>
          <p>Drag the group or use the arrow keys to move it.</p>
          <button className={styles.secondaryBtn} type="button" onClick={() => lineUp(true)}><Icon name="arrowRight"/>Arrange in a row</button>
          <button className={styles.secondaryBtn} type="button" onClick={() => lineUp(false)}><Icon name="list"/>Arrange in a column</button>
          <button className={styles.secondaryBtn} type="button" onClick={copyServices}
            title="Copy to any architecture (Ctrl+C)" aria-keyshortcuts="Control+c Meta+c"><Icon name="copy"/>Copy group</button>
          <button className={styles.secondaryBtn} type="button" onClick={() => insertServices(true)}><Icon name="layers"/>Duplicate group</button>
          <small>Copies include internal connections and notes. Imported resource links stay with the originals.</small>
          <button className={styles.dangerBtn} type="button" onClick={() => removeSelection(selection)}><Icon name="trash"/>Remove selected</button>
        </section> : selectedNode && selectedNodeService ? <>
          <div className={styles.inspectorHeader}>
            <span className={styles.panelKicker}>{selectedNodeIsSourceLinked ? 'Imported resource' : 'Service details'}</span>
            <button type="button" className={styles.closeButton} aria-label="Close service details" onClick={() => setSelectedId(null)}><Icon name="close"/></button>
          </div>
          <PlanningServiceIcon service={selectedNodeService} />
          {!selectedNodeIsSourceLinked && <label className={styles.serviceTypeField}>
            <span>Service type</span>
            <select ref={serviceTypeSelectRef} value={selectedNode.serviceKey} onChange={(event) => changeSelectedNodeService(event.target.value)}>
              {categories.slice(1).map((category) => <optgroup key={category} label={category}>
                {PLANNING_SERVICES.filter((service) => service.category === category).map((service) => (
                  <option key={service.key} value={service.key}>{service.name}</option>
                ))}
              </optgroup>)}
            </select>
          </label>}
          <PlanningServiceNameField key={selectedNode.id} node={selectedNode} inputRef={serviceNameInputRef} onEdit={renameNode} />
          <label className={styles.noteField}>Service notes
            <textarea key={selectedNode.id} rows={3} value={selectedNode.note || ''} placeholder="Add a decision or reminder…"
              maxLength={MAX_SERVICE_NOTE_LENGTH} onFocus={() => { noteEdited.current = false; }}
              onChange={event => {
                const note = event.target.value;
                setNodes(current => current.map(node => {
                  if (node.id !== selectedId) return node;
                  const next = { ...node, note };
                  if (!note) delete next.note;
                  return next;
                }), { coalesce: noteEdited.current });
                noteEdited.current = true;
              }}/>
          </label>
          <details className={styles.serviceGuide}><summary>About this service</summary>
          <p>{selectedServiceDetails?.[0] || 'AWS managed service selected for this architecture.'}</p>
          <div className={styles.realWorldUse}><span>Common use</span><p>{selectedServiceDetails?.[1] || 'Use this service as part of your planned AWS workload.'}</p></div></details>
          <dl>
            {selectedNode.terraformAddress ? <>
              <div><dt>Provenance</dt><dd>Imported from a Terraform plan</dd></div>
              <div><dt>Terraform address</dt><dd>{selectedNode.terraformAddress}</dd></div>
              <div><dt>Terraform resource type</dt><dd>{selectedNode.terraformResourceType}</dd></div>
            </> : selectedNode.provenance ? <><div><dt>Provenance</dt><dd>Imported from live topology</dd></div><div><dt>Original label</dt><dd>{selectedNode.originalResourceLabel}</dd></div><div><dt>Resource ID</dt><dd>{selectedNode.resourceId}</dd></div><div><dt>Live resource type</dt><dd>{selectedNode.liveResourceType}</dd></div><div><dt>Profile</dt><dd>{selectedNode.profile}</dd></div><div><dt>Region</dt><dd>{selectedNode.region}</dd></div>{selectedNode.liveResourceType === 'target_ip' && <div><dt>Availability Zone</dt><dd>{selectedNode.targetAvailabilityZone === undefined ? 'Not saved' : selectedNode.targetAvailabilityZone || 'Not reported'}</dd></div>}</> : null}
            <div><dt>Category</dt><dd>{selectedNodeService.category}</dd></div>
            <div><dt>Connections</dt><dd>{edges.filter((edge) => edge.source === selectedNode.id || edge.target === selectedNode.id).length}</dd></div>
          </dl>
          {selectedConnections.length ? <div className={styles.connectionList}><span>Connected relationships</span>{selectedConnections.map((edge) => {
            const otherNode = displayNodeById.get(edge.source === selectedNode.id ? edge.target : edge.source);
            return <div key={edge.id} className={styles.connectionItem}><div><button type="button" className={styles.followConnection} disabled={!otherNode}
              onClick={() => focusPlanningNode(otherNode)} title={`Go to ${otherNode?.name || 'service'}`}>
              <small>{edge.source === selectedNode.id ? 'To' : 'From'}</small> {otherNode?.name || 'service'}
            </button>
            {reversible.has(edge.id) && <button type="button" className={styles.reverseLink}
              onClick={() => setEdges(current => reverseConnection(current, edge.id))}
              aria-label={`Reverse connection with ${otherNode?.name || 'service'}`} title="Reverse connection">
              <Icon name="compare" size={14}/>
            </button>}
            <button type="button" onClick={() => removeEdge(edge.id)}
              aria-label={`Remove connection with ${otherNode?.name || 'service'}`} title="Remove connection">
              <Icon name="close" size={13} />
            </button></div>
            <PlanningConnectionLabelField edge={edge} otherNodeName={otherNode?.name} onCommit={updateConnectionLabel} />
            </div>;
          })}</div> : null}
          <button className={styles.duplicateBtn} type="button" onClick={copyServices}
            title="Copy to any architecture (Ctrl+C)" aria-keyshortcuts="Control+c Meta+c">
            <Icon name="copy" size={15} /> Copy service
          </button>
          <button className={styles.duplicateBtn} type="button" onClick={duplicateSelectedService}
            disabled={serviceLimitReached}
            title={serviceLimitReached ? 'Architecture service limit reached' : 'Create an unconnected copy on the canvas'}>
            <Icon name="layers" size={15} /> Duplicate service
          </button>
          <button className={styles.dangerBtn} type="button" onClick={() => removeSelection(selection)}><Icon name="trash" size={14} /> Remove service</button>
        </> : <PlanSummary key={planningDocument.id} nodes={nodes} edges={edges}
          renderServiceIcon={renderServiceIcon} onChoose={focusPlanningNode}/>}
      </aside>}
    </div>
  </>;
}
