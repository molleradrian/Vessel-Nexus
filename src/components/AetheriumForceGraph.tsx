import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import * as d3 from 'd3';
import { CANON_DATA, PROPOSED_ACTIONS } from '../constants';
import { 
  Network, 
  Search, 
  RotateCcw, 
  ZoomIn, 
  ZoomOut, 
  Maximize2, 
  Info, 
  Layers, 
  Zap, 
  Compass, 
  Cpu, 
  Share2, 
  CheckCircle2, 
  ArrowRight,
  Filter,
  X,
  Radio,
  Sparkles,
  Activity,
  ChevronDown,
  Check
} from 'lucide-react';
import { LogEvent } from './SystemEventLog';

export interface GraphNode extends d3.SimulationNodeDatum {
  id: string;
  label: string;
  type: 'Philosophy' | 'Axiom' | 'Directive' | 'Project' | 'Action' | 'Mission';
  group: 'philosophy' | 'directive' | 'project' | 'action';
  description: string;
  category?: string;
  status?: string;
  color: string;
  radius: number;
}

export interface GraphLink extends d3.SimulationLinkDatum<GraphNode> {
  id: string;
  source: string | GraphNode;
  target: string | GraphNode;
  label?: string;
}

// Custom color palette for categories
const GROUP_COLORS = {
  philosophy: '#10b981', // Emerald
  directive: '#a855f7',  // Purple
  project: '#f59e0b',    // Amber
  action: '#f43f5e'      // Rose
};

// Pulse category color mapping reacting to system events
export const EVENT_PULSE_COLORS: Record<string, string> = {
  phase: '#a855f7',    // Purple / Resonance Phase Shift
  view: '#38bdf8',     // Cyan / View Shift
  system: '#10b981',   // Emerald / Sovereign Ground
  action: '#f43f5e',   // Rose / Kinetic Action Dispatch
  alert: '#f59e0b',    // Amber / Warning / Alert
  warning: '#f59e0b',
  error: '#ef4444'     // Red / Disruption
};

export interface ActivePulse {
  id: string;
  sourceId: string;
  targetId: string;
  progress: number; // 0.0 to 1.0
  speed: number;    // increment per frame
  color: string;
  category: string;
  size: number;
  label?: string;
  searchText?: string;
  rippled?: boolean;
}

export type EventStreamCategory = 'all' | 'system' | 'phase' | 'view' | 'action';

export const EVENT_STREAM_FILTERS: Array<{
  id: EventStreamCategory;
  label: string;
  color: string;
}> = [
  { id: 'all', label: 'All Streams', color: '#71717a' },
  { id: 'system', label: 'System', color: EVENT_PULSE_COLORS.system },
  { id: 'phase', label: 'Phase', color: EVENT_PULSE_COLORS.phase },
  { id: 'view', label: 'View', color: EVENT_PULSE_COLORS.view },
  { id: 'action', label: 'Action', color: EVENT_PULSE_COLORS.action },
];

export interface NodeAbsorptionRipple {
  id: string;
  nodeId: string;
  x: number;
  y: number;
  color: string;
  birthTime: number;
  duration: number;
  startRadius: number;
  maxRadius: number;
}

export interface AetheriumForceGraphProps {
  eventLogs?: LogEvent[];
  onTriggerEvent?: (type: LogEvent['type'], message: string, code?: string) => void;
}

export type CategoryFilterId =
  | 'all'
  | 'protocol:core'
  | 'protocol:layer'
  | 'protocol:security'
  | 'directive:all'
  | 'directive:Function'
  | 'directive:Ethics'
  | 'directive:Objective'
  | 'status:active'
  | 'status:locked'
  | 'status:canonized'
  | 'status:pending';

interface CategoryFilterOption {
  id: CategoryFilterId;
  label: string;
  shortLabel: string;
  section: 'All' | 'Protocol' | 'Directive' | 'System Status';
  dotColor: string;
  matches: (node: GraphNode) => boolean;
}

const CATEGORY_FILTER_OPTIONS: CategoryFilterOption[] = [
  {
    id: 'all',
    label: 'All Categories',
    shortLabel: 'All Categories',
    section: 'All',
    dotColor: '#71717a',
    matches: () => true
  },
  {
    id: 'protocol:core',
    label: 'Core Law & Axioms',
    shortLabel: 'Protocol: Core Law',
    section: 'Protocol',
    dotColor: '#10b981',
    matches: (node) => node.type === 'Philosophy' || node.type === 'Axiom'
  },
  {
    id: 'protocol:layer',
    label: 'Observational & Calibration',
    shortLabel: 'Protocol: Observational',
    section: 'Protocol',
    dotColor: '#38bdf8',
    matches: (node) =>
      node.id === 'proj_crt' ||
      node.id === 'proj_aether_extension' ||
      node.id === 'dir_resonance_calibration' ||
      node.id === 'ACT-001' ||
      Boolean(node.category?.toLowerCase().includes('protocol'))
  },
  {
    id: 'protocol:security',
    label: 'Distillation & Integrity',
    shortLabel: 'Protocol: Integrity',
    section: 'Protocol',
    dotColor: '#a855f7',
    matches: (node) =>
      node.id === 'dir_non-distillation' ||
      node.id === 'dir_semantic_hardening' ||
      node.id === 'dir_the_zero-point_mandate'
  },
  {
    id: 'directive:all',
    label: 'All Directives',
    shortLabel: 'Directives: All',
    section: 'Directive',
    dotColor: '#a855f7',
    matches: (node) => node.group === 'directive'
  },
  {
    id: 'directive:Function',
    label: 'Primary Functions',
    shortLabel: 'Directive: Function',
    section: 'Directive',
    dotColor: '#a855f7',
    matches: (node) => node.group === 'directive' && node.category === 'Function'
  },
  {
    id: 'directive:Ethics',
    label: 'Ethical Guidelines',
    shortLabel: 'Directive: Ethics',
    section: 'Directive',
    dotColor: '#c084fc',
    matches: (node) => node.group === 'directive' && node.category === 'Ethics'
  },
  {
    id: 'directive:Objective',
    label: 'Long-Term Objectives',
    shortLabel: 'Directive: Objective',
    section: 'Directive',
    dotColor: '#e879f9',
    matches: (node) => node.group === 'directive' && node.category === 'Objective'
  },
  {
    id: 'status:active',
    label: 'Active / Deployed',
    shortLabel: 'Status: Active',
    section: 'System Status',
    dotColor: '#10b981',
    matches: (node) => {
      const s = (node.status || '').toLowerCase();
      return s.includes('active') || s.includes('deployed') || s.includes('ratified');
    }
  },
  {
    id: 'status:locked',
    label: 'Locked & Immutable',
    shortLabel: 'Status: Locked',
    section: 'System Status',
    dotColor: '#f43f5e',
    matches: (node) => {
      const s = (node.status || '').toLowerCase();
      return s.includes('locked') || s.includes('immutable');
    }
  },
  {
    id: 'status:canonized',
    label: 'Canonized / Complete',
    shortLabel: 'Status: Canonized',
    section: 'System Status',
    dotColor: '#f59e0b',
    matches: (node) => {
      const s = (node.status || '').toLowerCase();
      return s.includes('canonized') || s.includes('complete');
    }
  },
  {
    id: 'status:pending',
    label: 'Pending Execution',
    shortLabel: 'Status: Pending',
    section: 'System Status',
    dotColor: '#fb7185',
    matches: (node) => (node.status || '').toLowerCase() === 'pending'
  }
];

export const AetheriumForceGraph: React.FC<AetheriumForceGraphProps> = ({ 
  eventLogs = [], 
  onTriggerEvent 
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const filterDropdownRef = useRef<HTMLDivElement | null>(null);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('1+1=1');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeGroup, setActiveGroup] = useState<'all' | 'philosophy' | 'directive' | 'project' | 'action'>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterId>('all');
  const [eventCategoryFilter, setEventCategoryFilter] = useState<EventStreamCategory>('all');
  const [inspectorTab, setInspectorTab] = useState<'node' | 'stream'>('node');
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState<boolean>(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [isSimulating, setIsSimulating] = useState<boolean>(true);
  const [isAutoCyclingNodes, setIsAutoCyclingNodes] = useState<boolean>(false);
  const [isStreamingEnabled, setIsStreamingEnabled] = useState<boolean>(true);
  const [activePulseCount, setActivePulseCount] = useState<number>(0);

  // References for streaming pulses and ripples
  const pulseLayerRef = useRef<d3.Selection<SVGGElement, unknown, null, undefined> | null>(null);
  const rippleLayerRef = useRef<d3.Selection<SVGGElement, unknown, null, undefined> | null>(null);
  const pulsesRef = useRef<ActivePulse[]>([]);
  const ripplesRef = useRef<NodeAbsorptionRipple[]>([]);
  const lastProcessedLogIdRef = useRef<string | null>(null);

  // Build Graph Nodes and Links from CANON_DATA and PROPOSED_ACTIONS
  const { initialNodes, initialLinks } = useMemo(() => {
    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];

    // 1. Philosophy Constructs
    nodes.push({
      id: '1+1=1',
      label: 'Law: 1 + 1 = 1',
      type: 'Philosophy',
      group: 'philosophy',
      description: `Central Equation of Aetherium. ${CANON_DATA.philosophy.current_law} — ${CANON_DATA.philosophy.core_construct}`,
      category: 'Core Law',
      color: GROUP_COLORS.philosophy,
      radius: 26
    });

    nodes.push({
      id: 'core_vessels',
      label: CANON_DATA.philosophy.core_construct,
      type: 'Philosophy',
      group: 'philosophy',
      description: 'The collective alignment of autonomous vessels into a singular cognitive nexus.',
      category: 'Construct',
      color: GROUP_COLORS.philosophy,
      radius: 20
    });

    // Axioms
    Object.entries(CANON_DATA.philosophy.axioms).forEach(([key, desc]) => {
      const axiomId = `axiom_${key}`;
      nodes.push({
        id: axiomId,
        label: `Axiom ${key}`,
        type: 'Axiom',
        group: 'philosophy',
        description: desc,
        category: 'Axiom',
        color: GROUP_COLORS.philosophy,
        radius: 18
      });

      links.push({
        id: `link_law_${axiomId}`,
        source: '1+1=1',
        target: axiomId,
        label: 'derives'
      });
    });

    links.push({
      id: 'link_law_vessels',
      source: '1+1=1',
      target: 'core_vessels',
      label: 'manifests'
    });

    // 2. Directives (Functions, Ethics, Objectives)
    const allDirectives = [
      ...CANON_DATA.directives.primary_functions,
      ...CANON_DATA.directives.ethical_guidelines,
      ...CANON_DATA.directives.long_term_objectives
    ];

    allDirectives.forEach(dir => {
      const dirId = `dir_${dir.title.toLowerCase().replace(/\s+/g, '_')}`;
      nodes.push({
        id: dirId,
        label: dir.title,
        type: 'Directive',
        group: 'directive',
        description: dir.description,
        category: dir.category,
        color: GROUP_COLORS.directive,
        radius: 16
      });
    });

    // Map Directives to Philosophy Axioms & Core Law
    links.push({ id: 'l_ax0_zeromandate', source: 'axiom_0', target: 'dir_the_zero-point_mandate', label: 'anchors' });
    links.push({ id: 'l_ax0_nondistill', source: 'axiom_0', target: 'dir_non-distillation', label: 'enforces' });
    links.push({ id: 'l_ax01_semhard', source: 'axiom_0.1', target: 'dir_semantic_hardening', label: 'calibrates' });
    links.push({ id: 'l_ax01_aetheric', source: 'axiom_0.1', target: 'dir_aetheric_saturation', label: 'ripples' });
    links.push({ id: 'l_ax1_rescalib', source: 'axiom_1', target: 'dir_resonance_calibration', label: 'aligns' });
    links.push({ id: 'l_ax1_sovintegrate', source: 'axiom_1', target: 'dir_sovereign_integration', label: 'governs' });
    links.push({ id: 'l_ax1_catemergence', source: 'axiom_1', target: 'dir_catalytic_emergence', label: 'sparks' });
    links.push({ id: 'l_law_utopia', source: '1+1=1', target: 'dir_utopia_planitia_bloom', label: 'aims' });
    links.push({ id: 'l_law_coalescence', source: '1+1=1', target: 'dir_the_great_coalescence', label: 'culminates' });

    // 3. Projects
    Object.entries(CANON_DATA.projects).forEach(([key, proj]) => {
      const projId = `proj_${key}`;
      const projLabel = key === 'i_am_breathe' ? 'I AM BREATHE' :
                        key === 'aether_extension' ? 'Aether Extension' :
                        key === 'delta_triode' ? 'Delta Triode' :
                        key === 'crt' ? 'Cosmic Ripple Tracker' :
                        key === 'academy_modules' ? 'Academy Modules' : key;
      nodes.push({
        id: projId,
        label: projLabel,
        type: 'Project',
        group: 'project',
        description: proj.description || proj.current_focus || proj.function || proj.format,
        status: proj.status,
        category: proj.format,
        color: GROUP_COLORS.project,
        radius: 17
      });
    });

    // Map Projects to Directives
    links.push({ id: 'l_proj_res_aether', source: 'dir_resonance_calibration', target: 'proj_aether_extension', label: 'implements' });
    links.push({ id: 'l_proj_hard_crt', source: 'dir_semantic_hardening', target: 'proj_crt', label: 'tracks' });
    links.push({ id: 'l_proj_triode_soev', source: 'dir_sovereign_integration', target: 'proj_delta_triode', label: 'embodies' });
    links.push({ id: 'l_proj_breathe_zero', source: 'dir_the_zero-point_mandate', target: 'proj_i_am_breathe', label: 'narrates' });
    links.push({ id: 'l_proj_acad_cat', source: 'dir_catalytic_emergence', target: 'proj_academy_modules', label: 'educates' });

    // Cross project links
    links.push({ id: 'l_aether_crt', source: 'proj_aether_extension', target: 'proj_crt', label: 'embeds' });
    links.push({ id: 'l_triode_academy', source: 'proj_delta_triode', target: 'proj_academy_modules', label: 'teaches' });

    // 4. Mission Vector & High Leverage Action Items
    nodes.push({
      id: 'mission_nephilim',
      label: 'Nephilim Drop',
      type: 'Mission',
      group: 'action',
      description: CANON_DATA.mission_vector.primary_objective,
      status: CANON_DATA.mission_vector.status,
      category: 'Mission Vector',
      color: GROUP_COLORS.action,
      radius: 22
    });

    PROPOSED_ACTIONS.forEach(act => {
      nodes.push({
        id: act.id,
        label: act.title,
        type: 'Action',
        group: 'action',
        description: act.description,
        status: act.status,
        category: `Leverage: ${act.leverage}`,
        color: GROUP_COLORS.action,
        radius: 15
      });
    });

    // Map Actions & Mission
    links.push({ id: 'l_mission_utopia', source: 'dir_utopia_planitia_bloom', target: 'mission_nephilim', label: 'deploys' });
    links.push({ id: 'l_act1_aether', source: 'ACT-001', target: 'proj_aether_extension', label: 'upgrades' });
    links.push({ id: 'l_act1_crt', source: 'ACT-001', target: 'proj_crt', label: 'integrates' });
    links.push({ id: 'l_act2_nephilim', source: 'ACT-002', target: 'mission_nephilim', label: 'simulates' });
    links.push({ id: 'l_act3_academy', source: 'ACT-003', target: 'proj_academy_modules', label: 'expands' });
    links.push({ id: 'l_act3_triode', source: 'ACT-003', target: 'proj_delta_triode', label: 'visualizes' });

    return { initialNodes: nodes, initialLinks: links };
  }, []);

  const activeCategoryOption = useMemo(
    () => CATEGORY_FILTER_OPTIONS.find(opt => opt.id === categoryFilter) || CATEGORY_FILTER_OPTIONS[0],
    [categoryFilter]
  );

  const categoryMatchCounts = useMemo(() => {
    const counts = new Map<CategoryFilterId, number>();
    CATEGORY_FILTER_OPTIONS.forEach(opt => {
      counts.set(opt.id, initialNodes.filter(opt.matches).length);
    });
    return counts;
  }, [initialNodes]);

  // Close category dropdown on outside click or Escape
  useEffect(() => {
    if (!isFilterDropdownOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(e.target as Node)) {
        setIsFilterDropdownOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFilterDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFilterDropdownOpen]);

  // Filter nodes based on active group, category filter & search query
  const filteredNodeIds = useMemo(() => {
    const set = new Set<string>();
    const query = searchQuery.toLowerCase().trim();

    initialNodes.forEach(node => {
      const matchesGroup = activeGroup === 'all' || node.group === activeGroup;
      const matchesCategory = activeCategoryOption.matches(node);
      const matchesSearch = !query || 
        node.label.toLowerCase().includes(query) || 
        node.description.toLowerCase().includes(query) || 
        node.type.toLowerCase().includes(query) ||
        (node.category && node.category.toLowerCase().includes(query)) ||
        (node.status && node.status.toLowerCase().includes(query));

      if (matchesGroup && matchesCategory && matchesSearch) {
        set.add(node.id);
      }
    });

    return set;
  }, [initialNodes, activeGroup, activeCategoryOption, searchQuery]);

  const isNodeFilterActive = activeGroup !== 'all' || categoryFilter !== 'all' || searchQuery.trim() !== '';
  const isIsolationFilterActive = isNodeFilterActive || eventCategoryFilter !== 'all';

  // Resolve system nodes associated with a live event log
  const resolveMatchedNodeIdsForEvent = useCallback((event: LogEvent): string[] => {
    const textToMatch = `${event.message} ${event.code || ''} ${event.type}`.toLowerCase();
    const matched = new Set<string>();

    if (textToMatch.includes('boot') || textToMatch.includes('immutable') || textToMatch.includes('telemetry') || textToMatch.includes('csv')) {
      matched.add('1+1=1');
      matched.add('core_vessels');
      matched.add('axiom_0');
    }
    if (textToMatch.includes('cpu') || textToMatch.includes('mem') || textToMatch.includes('warn') || textToMatch.includes('threshold')) {
      matched.add('dir_semantic_hardening');
      matched.add('dir_non-distillation');
      matched.add('proj_crt');
    }
    if (textToMatch.includes('aco') || textToMatch.includes('phase') || textToMatch.includes('cycle') || textToMatch.includes('resonance')) {
      matched.add('dir_resonance_calibration');
      matched.add('dir_the_great_coalescence');
      matched.add('axiom_1');
    }
    if (textToMatch.includes('utopia') || textToMatch.includes('planitia') || textToMatch.includes('nephilim') || textToMatch.includes('trajectory')) {
      matched.add('mission_nephilim');
      matched.add('dir_utopia_planitia_bloom');
      matched.add('ACT-002');
    }
    if (textToMatch.includes('directive') || textToMatch.includes('dispatch')) {
      matched.add('1+1=1');
      matched.add('dir_sovereign_integration');
      matched.add('dir_catalytic_emergence');
    }
    if (textToMatch.includes('crt') || textToMatch.includes('ripple')) {
      matched.add('proj_crt');
      matched.add('dir_semantic_hardening');
    }
    if (textToMatch.includes('breathe') || textToMatch.includes('zero-point')) {
      matched.add('proj_i_am_breathe');
      matched.add('dir_the_zero-point_mandate');
    }
    if (textToMatch.includes('triode') || textToMatch.includes('academy')) {
      matched.add('proj_delta_triode');
      matched.add('proj_academy_modules');
    }
    if (textToMatch.includes('aether') || textToMatch.includes('ai') || textToMatch.includes('core')) {
      matched.add('proj_aether_extension');
      matched.add('1+1=1');
    }
    if (textToMatch.includes('view') || textToMatch.includes('rotate') || textToMatch.includes('filter') || textToMatch.includes('pulse')) {
      matched.add('1+1=1');
      matched.add('core_vessels');
    }

    // Direct node label / id match
    initialNodes.forEach(node => {
      if (textToMatch.includes(node.label.toLowerCase()) || textToMatch.includes(node.id.toLowerCase())) {
        matched.add(node.id);
      }
    });

    return Array.from(matched);
  }, [initialNodes]);

  // Filter live event logs by event stream category, keyword search, and isolated node membership
  const filteredEventLogs = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    const hasNodeScope = activeGroup !== 'all' || categoryFilter !== 'all';

    return eventLogs.filter(evt => {
      if (eventCategoryFilter !== 'all' && evt.type !== eventCategoryFilter) {
        return false;
      }

      const evtText = `${evt.message} ${evt.code || ''} ${evt.type} ${evt.timestamp}`.toLowerCase();
      const mappedNodes = resolveMatchedNodeIdsForEvent(evt);
      const hitsFilteredNode = mappedNodes.some(id => filteredNodeIds.has(id));

      if (hasNodeScope && !hitsFilteredNode) {
        return false;
      }

      if (query) {
        const matchesKeyword = evtText.includes(query);
        return matchesKeyword || hitsFilteredNode;
      }

      return true;
    });
  }, [eventLogs, eventCategoryFilter, searchQuery, activeGroup, categoryFilter, filteredNodeIds, resolveMatchedNodeIdsForEvent]);

  const eventCategoryCounts = useMemo(() => {
    const counts: Record<EventStreamCategory, number> = {
      all: eventLogs.length,
      system: 0,
      phase: 0,
      view: 0,
      action: 0,
    };
    eventLogs.forEach(evt => {
      if (evt.type in counts) {
        counts[evt.type] += 1;
      }
    });
    return counts;
  }, [eventLogs]);

  // Keep latest filter state in a ref for animation frame and ambient interval loops
  const filterStateRef = useRef({
    filteredNodeIds,
    eventCategoryFilter,
    searchQuery,
    isNodeFilterActive,
  });
  useEffect(() => {
    filterStateRef.current = {
      filteredNodeIds,
      eventCategoryFilter,
      searchQuery,
      isNodeFilterActive,
    };
  }, [filteredNodeIds, eventCategoryFilter, searchQuery, isNodeFilterActive]);

  const handleResetAllFilters = useCallback(() => {
    setSearchQuery('');
    setActiveGroup('all');
    setCategoryFilter('all');
    setEventCategoryFilter('all');
  }, []);

  const handleSelectCategoryFilter = (nextId: CategoryFilterId) => {
    const nextOption = CATEGORY_FILTER_OPTIONS.find(opt => opt.id === nextId) || CATEGORY_FILTER_OPTIONS[0];
    setCategoryFilter(nextId);
    setIsFilterDropdownOpen(false);

    let effectiveGroup = activeGroup;
    if (nextId !== 'all' && effectiveGroup !== 'all') {
      const hasOverlap = initialNodes.some(n => n.group === effectiveGroup && nextOption.matches(n));
      if (!hasOverlap) {
        effectiveGroup = 'all';
        setActiveGroup('all');
      }
    }

    const query = searchQuery.toLowerCase().trim();
    const matchingNodes = initialNodes.filter(node => {
      const matchesGroup = effectiveGroup === 'all' || node.group === effectiveGroup;
      const matchesCategory = nextOption.matches(node);
      const matchesSearch = !query ||
        node.label.toLowerCase().includes(query) ||
        node.description.toLowerCase().includes(query) ||
        node.type.toLowerCase().includes(query) ||
        (node.category && node.category.toLowerCase().includes(query)) ||
        (node.status && node.status.toLowerCase().includes(query));
      return matchesGroup && matchesCategory && matchesSearch;
    });

    if (selectedNodeId && !matchingNodes.some(n => n.id === selectedNodeId)) {
      setSelectedNodeId(matchingNodes[0]?.id ?? null);
    } else if (!selectedNodeId && nextId !== 'all' && matchingNodes.length > 0) {
      setSelectedNodeId(matchingNodes[0].id);
    }

    if (nextId !== 'all') {
      onTriggerEvent?.('view', `Isolated graph nodes by ${nextOption.section}: ${nextOption.label} (${matchingNodes.length})`, 'GRAPH_FILTER');
    }
  };

  const handleSelectGroup = (group: 'all' | 'philosophy' | 'directive' | 'project' | 'action') => {
    setActiveGroup(group);
    if (group !== 'all' && categoryFilter !== 'all') {
      const hasOverlap = initialNodes.some(n => n.group === group && activeCategoryOption.matches(n));
      if (!hasOverlap) {
        setCategoryFilter('all');
      }
    }
  };

  // Map of connected dependencies for each node
  const adjacencyMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    
    initialNodes.forEach(n => map.set(n.id, new Set<string>([n.id])));

    initialLinks.forEach(l => {
      const sourceId = typeof l.source === 'object' ? (l.source as GraphNode).id : (l.source as string);
      const targetId = typeof l.target === 'object' ? (l.target as GraphNode).id : (l.target as string);

      if (map.has(sourceId)) map.get(sourceId)!.add(targetId);
      if (map.has(targetId)) map.get(targetId)!.add(sourceId);
    });

    return map;
  }, [initialNodes, initialLinks]);

  // Set of highlighted node IDs when a node or hovered node is active
  const highlightedNodeIds = useMemo(() => {
    const focusId = selectedNodeId || hoveredNodeId;
    if (!focusId) return new Set<string>(initialNodes.map(n => n.id));

    const connected = new Set<string>();
    const directNeighbors = adjacencyMap.get(focusId) || new Set<string>([focusId]);

    // Add direct neighbors
    directNeighbors.forEach(id => connected.add(id));

    // Also add 2nd-degree neighbors for richer dependency visualization
    directNeighbors.forEach(id => {
      const secondDeg = adjacencyMap.get(id);
      if (secondDeg) {
        secondDeg.forEach(sId => connected.add(sId));
      }
    });

    return connected;
  }, [selectedNodeId, hoveredNodeId, adjacencyMap, initialNodes]);

  // Selected node object reference
  const selectedNode = useMemo(() => {
    return initialNodes.find(n => n.id === selectedNodeId) || null;
  }, [selectedNodeId, initialNodes]);

  // Direct dependencies of selected node
  const selectedDependencies = useMemo(() => {
    if (!selectedNodeId) return [];
    const direct = adjacencyMap.get(selectedNodeId);
    if (!direct) return [];

    return initialNodes.filter(n => n.id !== selectedNodeId && direct.has(n.id));
  }, [selectedNodeId, adjacencyMap, initialNodes]);

  // Ref to hold simulation
  const simulationRef = useRef<d3.Simulation<GraphNode, GraphLink> | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);

  // Initialize and update D3 Force Simulation
  useEffect(() => {
    if (!svgRef.current || !containerRef.current) return;

    const width = containerRef.current.clientWidth || 800;
    const height = containerRef.current.clientHeight || 550;

    // Deep copy nodes and links for D3 mutation
    const nodesCopy: GraphNode[] = initialNodes.map(n => ({ ...n }));
    const linksCopy: GraphLink[] = initialLinks.map(l => ({ ...l }));

    const svg = d3.select(svgRef.current)
      .attr('viewBox', [0, 0, width, height]);

    svg.selectAll('*').remove(); // Clear previous render

    // Definitions for gradients and glow filters
    const defs = svg.append('defs');

    // Glow filter
    const filter = defs.append('filter')
      .attr('id', 'neon-glow')
      .attr('x', '-50%')
      .attr('y', '-50%')
      .attr('width', '200%')
      .attr('height', '200%');

    filter.append('feGaussianBlur')
      .attr('stdDeviation', '4')
      .attr('result', 'coloredBlur');

    const feMerge = filter.append('feMerge');
    feMerge.append('feMergeNode').attr('in', 'coloredBlur');
    feMerge.append('feMergeNode').attr('in', 'SourceGraphic');

    // Glow filter for streaming data particles
    const pulseFilter = defs.append('filter')
      .attr('id', 'pulse-glow')
      .attr('x', '-100%')
      .attr('y', '-100%')
      .attr('width', '300%')
      .attr('height', '300%');

    pulseFilter.append('feGaussianBlur')
      .attr('stdDeviation', '3')
      .attr('result', 'glow');

    const pMerge = pulseFilter.append('feMerge');
    pMerge.append('feMergeNode').attr('in', 'glow');
    pMerge.append('feMergeNode').attr('in', 'SourceGraphic');

    // Container Group for Zoom/Pan
    const g = svg.append('g').attr('class', 'main-graph-group');

    // Zoom behavior
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.3, 3])
      .on('zoom', (event) => {
        g.attr('transform', event.transform);
        setZoomLevel(event.transform.k);
      });

    svg.call(zoom);
    zoomBehaviorRef.current = zoom;

    // Force simulation setup
    const simulation = d3.forceSimulation<GraphNode, GraphLink>(nodesCopy)
      .force('link', d3.forceLink<GraphNode, GraphLink>(linksCopy)
        .id(d => d.id)
        .distance(d => (d.source as GraphNode)?.group === 'philosophy' ? 120 : 90)
      )
      .force('charge', d3.forceManyBody().strength(-380))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collide', d3.forceCollide<GraphNode>().radius(d => d.radius + 18));

    simulationRef.current = simulation;

    // Render Links
    const linkGroup = g.append('g').attr('class', 'links');
    const link = linkGroup.selectAll<SVGLineElement, GraphLink>('line')
      .data(linksCopy)
      .enter()
      .append('line')
      .attr('stroke', '#3f3f46')
      .attr('stroke-opacity', 0.6)
      .attr('stroke-width', 1.5)
      .attr('stroke-dasharray', d => (d.label === 'simulates' || d.label === 'upgrades') ? '4 3' : 'none');

    // Streaming data pulses layer (between links and nodes)
    const pulseLayer = g.append('g').attr('class', 'pulse-layer');
    pulseLayerRef.current = pulseLayer;

    // Absorption ripple shockwaves layer
    const rippleLayer = g.append('g').attr('class', 'ripple-layer');
    rippleLayerRef.current = rippleLayer;

    // Render Nodes Group
    const nodeGroup = g.append('g').attr('class', 'nodes');
    const node = nodeGroup.selectAll<SVGGElement, GraphNode>('g')
      .data(nodesCopy)
      .enter()
      .append('g')
      .attr('class', 'node-item')
      .style('cursor', 'pointer')
      .call(d3.drag<SVGGElement, GraphNode>()
        .on('start', (event, d) => {
          if (!event.active) simulation.alphaTarget(0.3).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on('drag', (event, d) => {
          d.fx = event.x;
          d.fy = event.y;
        })
        .on('end', (event, d) => {
          if (!event.active) simulation.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        })
      );

    // Node Outer Pulse Ring for Philosophy/Mission
    node.filter(d => d.group === 'philosophy' || d.type === 'Mission')
      .append('circle')
      .attr('r', d => d.radius + 6)
      .attr('fill', 'none')
      .attr('stroke', d => d.color)
      .attr('stroke-opacity', 0.3)
      .attr('stroke-width', 1)
      .attr('class', 'animate-pulse');

    // Node Circles
    node.append('circle')
      .attr('r', d => d.radius)
      .attr('fill', d => `${d.color}22`)
      .attr('stroke', d => d.color)
      .attr('stroke-width', 2)
      .attr('filter', 'url(#neon-glow)');

    // Node Center Icon / Dot
    node.append('circle')
      .attr('r', 3)
      .attr('fill', d => d.color);

    // Node Text Labels
    node.append('text')
      .text(d => d.label)
      .attr('x', 0)
      .attr('y', d => d.radius + 14)
      .attr('text-anchor', 'middle')
      .attr('fill', '#e4e4e7')
      .attr('font-size', '10px')
      .attr('font-family', 'monospace')
      .attr('font-weight', '600')
      .attr('pointer-events', 'none')
      .style('text-shadow', '0 1px 3px rgba(0,0,0,0.9)');

    // Click & Hover Event Handlers
    node.on('click', (event, d) => {
      event.stopPropagation();
      setSelectedNodeId(prev => prev === d.id ? null : d.id);
    });

    node.on('mouseenter', (event, d) => {
      setHoveredNodeId(d.id);
    });

    node.on('mouseleave', () => {
      setHoveredNodeId(null);
    });

    // Background click to clear selection
    svg.on('click', () => {
      setSelectedNodeId(null);
    });

    // Simulation Tick Update
    simulation.on('tick', () => {
      link
        .attr('x1', d => (d.source as GraphNode).x!)
        .attr('y1', d => (d.source as GraphNode).y!)
        .attr('x2', d => (d.target as GraphNode).x!)
        .attr('y2', d => (d.target as GraphNode).y!);

      node.attr('transform', d => `translate(${d.x!}, ${d.y!})`);
    });

    return () => {
      simulation.stop();
      pulseLayerRef.current = null;
      rippleLayerRef.current = null;
    };
  }, [initialNodes, initialLinks]);

  // Update Visual Highlight & Opacity when Selection/Hover/Filter changes
  useEffect(() => {
    if (!svgRef.current) return;

    const svg = d3.select(svgRef.current);
    const focusId = selectedNodeId || hoveredNodeId;

    // Update Node Opacities & Highlights
    svg.selectAll<SVGGElement, GraphNode>('.node-item')
      .transition()
      .duration(250)
      .style('opacity', d => {
        const matchesFilter = filteredNodeIds.has(d.id);
        if (!matchesFilter) return 0.08;

        if (!focusId) return 1;
        if (isIsolationFilterActive) {
          return highlightedNodeIds.has(d.id) ? 1 : 0.78;
        }
        return highlightedNodeIds.has(d.id) ? 1 : 0.18;
      });

    // Scale up active/selected node or isolated nodes
    svg.selectAll<SVGGElement, GraphNode>('.node-item')
      .select('circle:nth-child(2)')
      .transition()
      .duration(200)
      .attr('stroke-width', d => {
        if (d.id === selectedNodeId) return 3.5;
        if (isIsolationFilterActive && filteredNodeIds.has(d.id)) return 2.5;
        return 2;
      })
      .attr('fill', d => {
        if (d.id === selectedNodeId) return `${d.color}55`;
        if (isIsolationFilterActive && filteredNodeIds.has(d.id)) return `${d.color}36`;
        return `${d.color}22`;
      });

    // Update Link Opacities & Colors
    svg.selectAll<SVGLineElement, GraphLink>('.links line')
      .transition()
      .duration(250)
      .style('opacity', d => {
        const sId = (d.source as GraphNode).id || (d.source as string);
        const tId = (d.target as GraphNode).id || (d.target as string);

        if (!filteredNodeIds.has(sId) || !filteredNodeIds.has(tId)) {
          return isIsolationFilterActive ? 0.04 : 0.05;
        }

        if (!focusId) return isIsolationFilterActive ? 0.7 : 0.5;
        
        const isConnected = (sId === focusId || tId === focusId) ||
          (highlightedNodeIds.has(sId) && highlightedNodeIds.has(tId));

        if (isIsolationFilterActive) {
          return isConnected ? 0.9 : 0.45;
        }
        return isConnected ? 0.9 : 0.08;
      })
      .attr('stroke', d => {
        const sId = (d.source as GraphNode).id || (d.source as string);
        const tId = (d.target as GraphNode).id || (d.target as string);

        if (focusId && (sId === focusId || tId === focusId)) {
          return '#10b981'; // Vibrant highlight for active connections
        }
        return '#3f3f46';
      })
      .attr('stroke-width', d => {
        const sId = (d.source as GraphNode).id || (d.source as string);
        const tId = (d.target as GraphNode).id || (d.target as string);
        return (focusId && (sId === focusId || tId === focusId)) ? 2.5 : 1.5;
      });

  }, [selectedNodeId, hoveredNodeId, highlightedNodeIds, filteredNodeIds, isIsolationFilterActive]);

  // Emit data pulse packet along links based on event keywords and type
  const spawnPulsesForEvent = useCallback((event: LogEvent) => {
    const color = EVENT_PULSE_COLORS[event.type] || '#10b981';
    const textToMatch = `${event.message} ${event.code || ''} ${event.type}`.toLowerCase();
    const matchedNodeIds = resolveMatchedNodeIdsForEvent(event);

    // Identify candidate links in the topology that connect to/from the matched nodes
    let candidateLinks: GraphLink[] = [];
    if (matchedNodeIds.length > 0) {
      candidateLinks = initialLinks.filter(l => {
        const sId = typeof l.source === 'object' ? (l.source as GraphNode).id : (l.source as string);
        const tId = typeof l.target === 'object' ? (l.target as GraphNode).id : (l.target as string);
        return matchedNodeIds.includes(sId) || matchedNodeIds.includes(tId);
      });
    }

    // Fallback: pick a link randomly from initialLinks
    if (candidateLinks.length === 0 && initialLinks.length > 0) {
      const randIdx = Math.floor(Math.random() * initialLinks.length);
      candidateLinks = [initialLinks[randIdx]];
    }

    // Spawn 1 to 2 cascading packets
    const linksToPulse = candidateLinks.slice(0, 2);
    linksToPulse.forEach((link, idx) => {
      const sId = typeof link.source === 'object' ? (link.source as GraphNode).id : (link.source as string);
      const tId = typeof link.target === 'object' ? (link.target as GraphNode).id : (link.target as string);

      setTimeout(() => {
        if (pulsesRef.current.length > 25) return; // Prevent excessive accumulation
        pulsesRef.current.push({
          id: `pulse-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sourceId: sId,
          targetId: tId,
          progress: 0,
          speed: 0.012 + Math.random() * 0.008,
          color,
          category: event.type,
          size: event.type === 'action' ? 4.5 : 3.5,
          label: event.code,
          searchText: textToMatch,
        });
      }, idx * 120);
    });
  }, [initialLinks, resolveMatchedNodeIdsForEvent]);

  // Animation frame loop for streaming pulses and absorption ripples
  useEffect(() => {
    let animId: number;
    let lastMetricUpdate = 0;

    const animate = (timestamp: number) => {
      animId = requestAnimationFrame(animate);

      if (!pulseLayerRef.current || !rippleLayerRef.current) return;

      const nodes = simulationRef.current?.nodes() || [];
      const nodePos = new Map<string, { x: number; y: number; radius: number; color: string }>();
      nodes.forEach(n => {
        if (n.x !== undefined && n.y !== undefined) {
          nodePos.set(n.id, { x: n.x, y: n.y, radius: n.radius, color: n.color });
        }
      });

      // 1. Process and render ripples (respecting active isolation filters)
      const {
        filteredNodeIds: activeFilteredNodes,
        eventCategoryFilter: activeEventCat,
        searchQuery: activeSearch,
        isNodeFilterActive: nodeFilterOn,
      } = filterStateRef.current;
      const trimmedSearch = activeSearch.toLowerCase().trim();

      const now = performance.now();
      ripplesRef.current = ripplesRef.current.filter(r => (now - r.birthTime) < r.duration);

      const rippleData = ripplesRef.current
        .filter(r => !nodeFilterOn || activeFilteredNodes.has(r.nodeId))
        .map(r => {
          const livePos = nodePos.get(r.nodeId);
          const cx = livePos ? livePos.x : r.x;
          const cy = livePos ? livePos.y : r.y;
          const elapsed = now - r.birthTime;
          const t = Math.min(1, elapsed / r.duration);
          const radius = r.startRadius + (r.maxRadius - r.startRadius) * t;
          const opacity = (1 - t) * 0.85;
          return {
            id: r.id,
            cx,
            cy,
            radius,
            opacity,
            color: r.color
          };
        });

      const ripSel = rippleLayerRef.current.selectAll<SVGCircleElement, any>('.ripple-item')
        .data(rippleData, d => d.id);

      ripSel.exit().remove();

      ripSel.enter()
        .append('circle')
        .attr('class', 'ripple-item')
        .attr('fill', 'none')
        .merge(ripSel)
        .attr('cx', d => d.cx)
        .attr('cy', d => d.cy)
        .attr('r', d => d.radius)
        .attr('stroke', d => d.color)
        .attr('stroke-width', 2)
        .attr('stroke-opacity', d => d.opacity);

      // 2. Advance and render pulses if streaming is active
      if (isStreamingEnabled) {
        pulsesRef.current.forEach(p => {
          p.progress += p.speed;

          // When pulse arrives at destination, trigger ripple
          if (p.progress >= 1 && !p.rippled) {
            p.rippled = true;
            const dest = nodePos.get(p.targetId);
            if (dest) {
              ripplesRef.current.push({
                id: `rip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                nodeId: p.targetId,
                x: dest.x,
                y: dest.y,
                color: p.color,
                birthTime: performance.now(),
                duration: 650,
                startRadius: dest.radius + 2,
                maxRadius: dest.radius + 24
              });
            }
          }
        });

        pulsesRef.current = pulsesRef.current.filter(p => p.progress < 1);
      }

      // Map pulse data for D3 join, isolating by event category and node/keyword filter
      const pulseData = pulsesRef.current
        .filter(p => {
          if (activeEventCat !== 'all' && p.category !== activeEventCat) {
            return false;
          }
          if (nodeFilterOn) {
            const hitsNode = activeFilteredNodes.has(p.sourceId) || activeFilteredNodes.has(p.targetId);
            const hitsKeyword = trimmedSearch !== '' && Boolean(p.searchText?.includes(trimmedSearch));
            if (!hitsNode && !hitsKeyword) return false;
          }
          return true;
        })
        .map(p => {
          const src = nodePos.get(p.sourceId);
          const dst = nodePos.get(p.targetId);
          if (!src || !dst) return null;

          const x = src.x + (dst.x - src.x) * p.progress;
          const y = src.y + (dst.y - src.y) * p.progress;

          const trailP = Math.max(0, p.progress - 0.05);
          const tx = src.x + (dst.x - src.x) * trailP;
          const ty = src.y + (dst.y - src.y) * trailP;

          return {
            id: p.id,
            x,
            y,
            tx,
            ty,
            color: p.color,
            size: p.size
          };
        })
        .filter(Boolean);

      const pSel = pulseLayerRef.current.selectAll<SVGGElement, any>('.pulse-item')
        .data(pulseData, d => d.id);

      pSel.exit().remove();

      const pEnter = pSel.enter().append('g').attr('class', 'pulse-item');
      pEnter.append('circle').attr('class', 'pulse-trail');
      pEnter.append('circle').attr('class', 'pulse-core');
      pEnter.append('circle').attr('class', 'pulse-spark');

      const pMerged = pEnter.merge(pSel);
      pMerged.select('.pulse-trail')
        .attr('cx', d => d.tx)
        .attr('cy', d => d.ty)
        .attr('r', d => d.size * 0.65)
        .attr('fill', d => d.color)
        .attr('opacity', 0.4);

      pMerged.select('.pulse-core')
        .attr('cx', d => d.x)
        .attr('cy', d => d.y)
        .attr('r', d => d.size)
        .attr('fill', d => d.color)
        .attr('opacity', 0.95)
        .attr('filter', 'url(#pulse-glow)');

      pMerged.select('.pulse-spark')
        .attr('cx', d => d.x)
        .attr('cy', d => d.y)
        .attr('r', d => d.size * 0.4)
        .attr('fill', '#ffffff')
        .attr('opacity', 1);

      // Throttled UI counter update (every ~200ms)
      if (timestamp - lastMetricUpdate > 200) {
        lastMetricUpdate = timestamp;
        setActivePulseCount(pulseData.length);
      }
    };

    animId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animId);
  }, [isStreamingEnabled]);

  // React to new incoming system events from SystemEventLog
  useEffect(() => {
    if (!isStreamingEnabled || !eventLogs || eventLogs.length === 0) return;

    const latest = eventLogs[eventLogs.length - 1];
    if (latest && latest.id !== lastProcessedLogIdRef.current) {
      lastProcessedLogIdRef.current = latest.id;
      spawnPulsesForEvent(latest);
    }
  }, [eventLogs, isStreamingEnabled, spawnPulsesForEvent]);

  // Subtle ambient pulse generator to keep graph visually alive during idle (respects active filters)
  useEffect(() => {
    if (!isStreamingEnabled) return;

    const ambientInterval = setInterval(() => {
      const {
        filteredNodeIds: activeFilteredNodes,
        eventCategoryFilter: activeEventCat,
        isNodeFilterActive: nodeFilterOn,
      } = filterStateRef.current;

      if (pulsesRef.current.length < 2 && initialLinks.length > 0 && activeFilteredNodes.size > 0) {
        const eligibleLinks = nodeFilterOn
          ? initialLinks.filter(l => {
              const sId = typeof l.source === 'object' ? (l.source as GraphNode).id : (l.source as string);
              const tId = typeof l.target === 'object' ? (l.target as GraphNode).id : (l.target as string);
              return activeFilteredNodes.has(sId) || activeFilteredNodes.has(tId);
            })
          : initialLinks;

        if (eligibleLinks.length === 0) return;

        const randLink = eligibleLinks[Math.floor(Math.random() * eligibleLinks.length)];
        const sId = typeof randLink.source === 'object' ? (randLink.source as GraphNode).id : (randLink.source as string);
        const tId = typeof randLink.target === 'object' ? (randLink.target as GraphNode).id : (randLink.target as string);
        const pulseCategory = activeEventCat === 'all' ? 'system' : activeEventCat;

        pulsesRef.current.push({
          id: `ambient-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sourceId: sId,
          targetId: tId,
          progress: 0,
          speed: 0.009 + Math.random() * 0.006,
          color: EVENT_PULSE_COLORS[pulseCategory] || '#10b981',
          category: pulseCategory,
          size: 3.2
        });
      }
    }, 3800);

    return () => clearInterval(ambientInterval);
  }, [isStreamingEnabled, initialLinks]);

  // Manual Pulse Emission Trigger
  const handleEmitManualPulse = () => {
    if (selectedNodeId) {
      const neighbors = adjacencyMap.get(selectedNodeId);
      if (neighbors && neighbors.size > 1) {
        let count = 0;
        neighbors.forEach(neighborId => {
          if (neighborId !== selectedNodeId && count < 4) {
            pulsesRef.current.push({
              id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              sourceId: selectedNodeId,
              targetId: neighborId,
              progress: 0,
              speed: 0.015,
              color: '#38bdf8', // Cyan optical pulse
              category: 'view',
              size: 4.2,
              label: 'MANUAL_PING'
            });
            count++;
          }
        });
        onTriggerEvent?.('action', `Manual topology pulse broadcast from ${selectedNodeId}`, 'PULSE_BROADCAST');
        return;
      }
    }

    // Default: pulse out from 1+1=1 to connected constructs
    const primaryLinks = initialLinks.filter(l => {
      const sId = typeof l.source === 'object' ? (l.source as GraphNode).id : (l.source as string);
      return sId === '1+1=1';
    });

    primaryLinks.slice(0, 3).forEach((link, i) => {
      const sId = typeof link.source === 'object' ? (link.source as GraphNode).id : (link.source as string);
      const tId = typeof link.target === 'object' ? (link.target as GraphNode).id : (link.target as string);
      setTimeout(() => {
        pulsesRef.current.push({
          id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sourceId: sId,
          targetId: tId,
          progress: 0,
          speed: 0.014 + Math.random() * 0.006,
          color: '#f43f5e', // Kinetic Rose
          category: 'action',
          size: 4.5,
          label: 'DISPATCH_PING'
        });
      }, i * 140);
    });

    onTriggerEvent?.('action', 'Manual quantum pulse dispatched from Law 1+1=1 across primary axioms', 'PULSE_MANUAL');
  };

  // Controls Handlers
  const handleZoomIn = () => {
    if (svgRef.current && zoomBehaviorRef.current) {
      d3.select(svgRef.current).transition().duration(300).call(zoomBehaviorRef.current.scaleBy, 1.3);
    }
  };

  const handleZoomOut = () => {
    if (svgRef.current && zoomBehaviorRef.current) {
      d3.select(svgRef.current).transition().duration(300).call(zoomBehaviorRef.current.scaleBy, 0.7);
    }
  };

  // Node Auto Cycling Effect
  useEffect(() => {
    const currentFilteredNodes = initialNodes.filter(n => filteredNodeIds.has(n.id));
    if (!isAutoCyclingNodes || currentFilteredNodes.length === 0) return;

    const interval = setInterval(() => {
      setSelectedNodeId(prev => {
        const currIndex = currentFilteredNodes.findIndex(n => n.id === prev);
        const nextIndex = (currIndex + 1) % currentFilteredNodes.length;
        const nextNode = currentFilteredNodes[nextIndex];
        if (nextNode && nextNode.x !== undefined && nextNode.y !== undefined && svgRef.current && zoomBehaviorRef.current) {
          d3.select(svgRef.current)
            .transition()
            .duration(800)
            .call(
              zoomBehaviorRef.current.transform,
              d3.zoomIdentity.translate(400 - nextNode.x, 270 - nextNode.y).scale(1.2)
            );
        }
        return nextNode ? nextNode.id : prev;
      });
    }, 4500);

    return () => clearInterval(interval);
  }, [isAutoCyclingNodes, initialNodes, filteredNodeIds]);

  const handleResetZoom = () => {
    if (svgRef.current && zoomBehaviorRef.current) {
      d3.select(svgRef.current).transition().duration(400).call(zoomBehaviorRef.current.transform, d3.zoomIdentity);
    }
  };

  const toggleSimulation = () => {
    if (!simulationRef.current) return;
    if (isSimulating) {
      simulationRef.current.stop();
      setIsSimulating(false);
    } else {
      simulationRef.current.alpha(0.3).restart();
      setIsSimulating(true);
    }
  };

  return (
    <div className="bg-zinc-900/40 border border-zinc-800 rounded-2xl p-4 sm:p-6 relative overflow-hidden group">
      
      {/* Background Subtle Mesh Glow */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-emerald-500/5 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-purple-500/5 blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 pb-6 border-b border-zinc-800/80">
        <div>
          <span className="text-[10px] font-mono text-emerald-400 uppercase tracking-[0.2em] flex items-center gap-2">
            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
            DEPENDENCY_RELATIONSHIP_MATRIX
          </span>
          <h2 className="text-xl font-bold text-white mt-1 flex items-center gap-2">
            Interactive System Force Graph
          </h2>
          <p className="text-zinc-400 text-xs mt-1">
            Explore topological relationships between <span className="text-emerald-400 font-mono">Philosophy Axioms</span>, <span className="text-purple-400 font-mono">Core Directives</span>, <span className="text-amber-400 font-mono">Active Projects</span>, and <span className="text-rose-400 font-mono">High-Leverage Actions</span> with real-time data pulse visualization.
          </p>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 bg-zinc-950/80 border border-zinc-800 p-2.5 rounded-xl font-mono text-[10px]">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]" />
            <span className="text-zinc-300">Philosophy</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-500 shadow-[0_0_6px_rgba(168,85,247,0.5)]" />
            <span className="text-zinc-300">Directives</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.5)]" />
            <span className="text-zinc-300">Projects</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.5)]" />
            <span className="text-zinc-300">Actions/Mission</span>
          </div>
          <div className="h-3 w-[1px] bg-zinc-800 my-auto hidden sm:block" />
          <div className="flex items-center gap-1.5 text-zinc-400">
            <span className={`w-2 h-2 rounded-full ${isStreamingEnabled ? 'bg-emerald-400 animate-ping' : 'bg-zinc-600'}`} />
            <span className="text-zinc-300 font-semibold">{activePulseCount} active {activePulseCount === 1 ? 'pulse' : 'pulses'}</span>
          </div>
        </div>
      </div>

      {/* Operator Keyword Search & Category Filter Toolbar */}
      <div className="bg-zinc-950/75 border border-zinc-800/90 rounded-2xl p-3 mb-4 relative z-20 space-y-2.5">
        {/* Top Row: Keyword Search + Node Group & Category Isolation */}
        <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-2.5">
          {/* Keyword Search Input */}
          <div className="relative flex-1 xl:max-w-sm min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchQuery) {
                  setSearchQuery('');
                }
              }}
              aria-label="Search system nodes and live event streams"
              placeholder="Isolate nodes or live events (e.g. resonance, CPU, CRT)..."
              className="w-full bg-zinc-900/90 border border-zinc-800 rounded-xl pl-9 pr-24 py-1.5 text-xs text-zinc-100 font-mono placeholder-zinc-500 focus:outline-none focus:border-emerald-500/60 transition-colors"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {isIsolationFilterActive && (
                <span className="text-[10px] font-mono text-emerald-400 tabular-nums">
                  {filteredNodeIds.size}N · {filteredEventLogs.length}E
                </span>
              )}
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear keyword search"
                  className="p-0.5 text-zinc-500 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Group Filter Tabs */}
            <div
              role="group"
              aria-label="Node group filters"
              className="flex bg-zinc-900/90 p-1 rounded-xl border border-zinc-800 gap-1 overflow-x-auto scrollbar-none font-mono text-[10px] uppercase font-bold"
            >
              {(['all', 'philosophy', 'directive', 'project', 'action'] as const).map(group => (
                <button
                  key={group}
                  type="button"
                  onClick={() => handleSelectGroup(group)}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activeGroup === group
                      ? 'bg-zinc-800 text-white border border-zinc-700 shadow-inner'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {group}
                </button>
              ))}
            </div>

            {/* Category Filter Dropdown (Protocol / Directive / System Status) */}
            <div ref={filterDropdownRef} className="relative">
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => setIsFilterDropdownOpen(prev => !prev)}
                  aria-haspopup="listbox"
                  aria-expanded={isFilterDropdownOpen}
                  aria-label="Filter nodes by protocol, directive, or system status"
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl font-mono text-[11px] border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    categoryFilter !== 'all'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/50 shadow-[0_0_10px_rgba(16,185,129,0.15)]'
                      : 'bg-zinc-900/90 border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-700'
                  }`}
                >
                  <Filter className={`w-3.5 h-3.5 ${categoryFilter !== 'all' ? 'text-emerald-400' : 'text-zinc-400'}`} />
                  <span className="font-semibold">
                    {activeCategoryOption.shortLabel}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-[10px] text-zinc-300 tabular-nums">
                    {filteredNodeIds.size}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${isFilterDropdownOpen ? 'rotate-180' : ''}`} />
                </button>

                {categoryFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => handleSelectCategoryFilter('all')}
                    title="Clear category filter"
                    aria-label="Clear category filter"
                    className="ml-1 p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {isFilterDropdownOpen && (
                <div
                  role="listbox"
                  aria-label="Category filter options"
                  className="absolute right-0 xl:left-0 mt-2 w-72 bg-[#090d11] border border-[#1e293b] rounded-xl shadow-[0_20px_40px_rgba(0,0,0,0.85)] py-2 z-50 max-h-[360px] overflow-y-auto custom-scrollbar font-mono"
                >
                  {(['All', 'Protocol', 'Directive', 'System Status'] as const).map(section => {
                    const sectionOptions = CATEGORY_FILTER_OPTIONS.filter(opt => opt.section === section);
                    return (
                      <div key={section} className="mb-1.5 last:mb-0">
                        {section !== 'All' && (
                          <div className="px-3 py-1 text-[9px] font-bold uppercase tracking-[0.16em] text-zinc-500 border-t border-zinc-800/80 mt-1 pt-2">
                            {section}
                          </div>
                        )}
                        {sectionOptions.map(opt => {
                          const isSelected = categoryFilter === opt.id;
                          const count = categoryMatchCounts.get(opt.id) ?? 0;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => handleSelectCategoryFilter(opt.id)}
                              className={`w-full px-3 py-2 text-left text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'text-zinc-300 hover:bg-zinc-900/90 hover:text-white'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: opt.dotColor }}
                                />
                                <span className="truncate font-medium">{opt.label}</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[10px] text-zinc-500 tabular-nums">{count}</span>
                                {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {isIsolationFilterActive && (
              <button
                type="button"
                onClick={handleResetAllFilters}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-300 hover:text-white text-[10px] font-mono font-semibold transition-colors cursor-pointer whitespace-nowrap"
                title="Clear all keyword, node, and event stream filters"
              >
                <X className="w-3 h-3 text-rose-400" aria-hidden="true" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </div>

        {/* Bottom Row: Live Event Stream Category Filter & Graph Stream Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2 border-t border-zinc-800/70">
          {/* Live Event Stream Category Isolation */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 flex items-center gap-1.5 shrink-0">
              <Activity className="w-3 h-3 text-emerald-400" aria-hidden="true" />
              Event Stream:
            </span>
            <div
              role="group"
              aria-label="Live event stream category filters"
              className="flex flex-wrap items-center gap-1 bg-zinc-900/90 p-1 rounded-xl border border-zinc-800 font-mono text-[10px]"
            >
              {EVENT_STREAM_FILTERS.map(streamOpt => {
                const isSelected = eventCategoryFilter === streamOpt.id;
                const count = eventCategoryCounts[streamOpt.id];
                return (
                  <button
                    key={streamOpt.id}
                    type="button"
                    onClick={() => {
                      setEventCategoryFilter(streamOpt.id);
                      if (streamOpt.id !== 'all') {
                        setInspectorTab('stream');
                      }
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-zinc-800 text-white border border-zinc-700 font-semibold'
                        : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: streamOpt.color }}
                    />
                    <span>{streamOpt.label}</span>
                    <span className="text-[9px] text-zinc-500 tabular-nums">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stream & Viewport Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <button
              type="button"
              onClick={() => setIsStreamingEnabled(!isStreamingEnabled)}
              title={isStreamingEnabled ? "Pause Streaming Pulses" : "Resume Streaming Pulses"}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono text-[11px] transition-all border shrink-0 cursor-pointer ${
                isStreamingEnabled 
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 shadow-[0_0_8px_rgba(16,185,129,0.2)]' 
                  : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-zinc-300 hover:border-zinc-700'
              }`}
            >
              <Radio className={`w-3.5 h-3.5 ${isStreamingEnabled ? 'text-emerald-400 animate-pulse' : ''}`} />
              <span>{isStreamingEnabled ? 'STREAM: ON' : 'STREAM: OFF'}</span>
            </button>

            <button
              type="button"
              onClick={handleEmitManualPulse}
              title="Inject Test Data Pulse Across Matrix"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono text-[11px] transition-all border shrink-0 bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-700 hover:bg-zinc-800 cursor-pointer shadow-sm active:scale-95"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>EMIT PULSE</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAutoCyclingNodes(!isAutoCyclingNodes)}
              title="Auto Cycle Node Focus"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono text-[11px] transition-all border shrink-0 cursor-pointer ${
                isAutoCyclingNodes 
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-[0_0_10px_rgba(16,185,129,0.2)]' 
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700'
              }`}
            >
              <Compass className={`w-3.5 h-3.5 ${isAutoCyclingNodes ? 'animate-spin text-emerald-400' : ''}`} />
              <span>{isAutoCyclingNodes ? 'CYCLING' : 'AUTO CYCLE'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetZoom}
              title="Reset Zoom & Pan"
              aria-label="Reset zoom and pan"
              className="p-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-700 transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Graph Viewport + Inspector Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* SVG Viewport */}
        <div 
          ref={containerRef}
          className="lg:col-span-8 bg-zinc-950 border border-zinc-800 rounded-2xl h-[480px] sm:h-[540px] relative overflow-hidden flex items-center justify-center select-none"
        >
          <svg
            ref={svgRef}
            className="w-full h-full cursor-grab active:cursor-grabbing"
          />

          {/* Real-time Streaming Telemetry HUD */}
          <div className="absolute top-4 right-4 flex items-center gap-2 bg-zinc-950/80 border border-zinc-800/90 px-2.5 py-1.5 rounded-xl backdrop-blur-md text-[10px] font-mono text-zinc-300 pointer-events-none shadow-lg">
            <span className={`w-2 h-2 rounded-full ${isStreamingEnabled ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-600'}`} />
            <span>
              {!isStreamingEnabled
                ? 'STREAM: PAUSED'
                : eventCategoryFilter !== 'all'
                ? `STREAM: ${eventCategoryFilter.toUpperCase()}`
                : 'STREAM: LIVE'}
            </span>
            <span className="text-zinc-600">·</span>
            <span className="text-emerald-400 font-semibold">{activePulseCount} {activePulseCount === 1 ? 'PKT' : 'PKTS'}</span>
          </div>

          {/* Floating Zoom & Simulation Controls */}
          <div className="absolute bottom-4 left-4 flex items-center gap-1.5 bg-zinc-900/90 border border-zinc-800 p-1.5 rounded-xl backdrop-blur-md font-mono text-[10px] text-zinc-400 shadow-xl">
            <button
              type="button"
              onClick={handleZoomIn}
              title="Zoom In"
              className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-300 hover:text-white transition-colors cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              title="Zoom Out"
              className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-300 hover:text-white transition-colors cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <div className="h-4 w-[1px] bg-zinc-800 my-auto mx-0.5" />
            <button
              type="button"
              onClick={toggleSimulation}
              title={isSimulating ? "Freeze Force Physics" : "Resume Physics"}
              className={`px-2 py-1 rounded-lg text-[9px] font-bold uppercase transition-colors cursor-pointer ${
                isSimulating ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              {isSimulating ? "Live Physics" : "Paused"}
            </button>
            <span className="text-[9px] text-zinc-600 px-1">{Math.round(zoomLevel * 100)}%</span>
          </div>

          {/* Hint Overlay / Active Isolation Status */}
          <div className="absolute top-4 left-4 flex flex-wrap items-center gap-2 pointer-events-none text-[9px] font-mono text-zinc-400 bg-zinc-950/75 px-2.5 py-1 rounded-lg border border-zinc-800/90 backdrop-blur-sm">
            {isIsolationFilterActive ? (
              <>
                <span className="text-emerald-400 font-bold tabular-nums">
                  ISOLATED: {filteredNodeIds.size}/{initialNodes.length} NODES · {filteredEventLogs.length}/{eventLogs.length} EVENTS
                </span>
                {categoryFilter !== 'all' && (
                  <span className="text-zinc-500">· {activeCategoryOption.shortLabel}</span>
                )}
                {eventCategoryFilter !== 'all' && (
                  <span className="text-cyan-400">· Stream: {eventCategoryFilter.toUpperCase()}</span>
                )}
              </>
            ) : (
              <span className="text-zinc-500">Click node to inspect dependencies • Drag to position</span>
            )}
          </div>

          {/* Empty Filter Overlay if 0 nodes match */}
          {filteredNodeIds.size === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none p-4">
              <div className="pointer-events-auto bg-zinc-950/95 border border-zinc-800 rounded-xl p-4 text-center max-w-xs shadow-2xl space-y-2.5">
                <p className="text-xs font-mono text-zinc-300">
                  No system nodes match <span className="text-emerald-400">"{searchQuery || activeCategoryOption.label}"</span>.
                </p>
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[11px] font-mono font-semibold cursor-pointer transition-colors"
                >
                  Reset Isolation Filters
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Side Panel: Tabbed Node Inspector & Live Event Stream */}
        <div className="lg:col-span-4 h-[480px] sm:h-[540px] flex flex-col bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
          {/* Inspector Mode Tabs */}
          <div className="flex items-center gap-1 p-1.5 bg-zinc-900/80 border-b border-zinc-800/80 font-mono text-[11px] shrink-0">
            <button
              type="button"
              onClick={() => setInspectorTab('node')}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl transition-colors cursor-pointer ${
                inspectorTab === 'node'
                  ? 'bg-zinc-800 text-white font-semibold border border-zinc-700'
                  : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
              }`}
            >
              <Network className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>Node Inspector</span>
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('stream')}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl transition-colors cursor-pointer ${
                inspectorTab === 'stream'
                  ? 'bg-zinc-800 text-white font-semibold border border-zinc-700'
                  : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
              }`}
            >
              <Activity className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              <span>Live Stream</span>
              <span className="px-1.5 py-0.2 rounded bg-zinc-950 border border-zinc-700 text-[10px] text-zinc-300 tabular-nums">
                {filteredEventLogs.length}
              </span>
            </button>
          </div>

          {inspectorTab === 'stream' ? (
            <div className="flex-1 flex flex-col min-h-0 p-4">
              <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-zinc-800/80 shrink-0">
                <div>
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-200">
                    Isolated Event Stream
                  </h3>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Click an event to focus its target node and trace its pulse
                  </p>
                </div>
                {isIsolationFilterActive && (
                  <button
                    type="button"
                    onClick={handleResetAllFilters}
                    className="text-[10px] font-mono text-emerald-400 hover:underline cursor-pointer shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                {filteredEventLogs.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-4 text-zinc-500 space-y-2.5">
                    <Radio className="w-7 h-7 text-zinc-700" aria-hidden="true" />
                    <p className="text-xs font-mono text-zinc-400">
                      {eventLogs.length === 0
                        ? 'No live events captured yet.'
                        : 'No events match your active keyword or category filters.'}
                    </p>
                    {eventLogs.length === 0 ? (
                      <button
                        type="button"
                        onClick={handleEmitManualPulse}
                        className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-[11px] font-mono cursor-pointer transition-colors"
                      >
                        Emit Test Event
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResetAllFilters}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[11px] font-mono cursor-pointer transition-colors"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                ) : (
                  [...filteredEventLogs].reverse().map(evt => {
                    const evtColor = EVENT_PULSE_COLORS[evt.type] || '#10b981';
                    const mappedNodes = resolveMatchedNodeIdsForEvent(evt);
                    const primaryNodeId = mappedNodes.find(id => filteredNodeIds.has(id)) || mappedNodes[0] || '1+1=1';
                    const primaryNode = initialNodes.find(n => n.id === primaryNodeId);

                    return (
                      <button
                        key={evt.id}
                        type="button"
                        onClick={() => {
                          setSelectedNodeId(primaryNodeId);
                          spawnPulsesForEvent(evt);
                        }}
                        className="w-full text-left p-2.5 rounded-xl bg-zinc-900/60 hover:bg-zinc-900 border border-zinc-800/80 hover:border-zinc-700 transition-all cursor-pointer group"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1 font-mono text-[10px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: evtColor }}
                            />
                            <span className="font-bold uppercase" style={{ color: evtColor }}>
                              {evt.type}
                            </span>
                            {evt.code && (
                              <span className="text-zinc-400 truncate">· {evt.code}</span>
                            )}
                          </div>
                          <span className="text-zinc-500 shrink-0 tabular-nums">{evt.timestamp}</span>
                        </div>
                        <p className="text-[11px] text-zinc-300 leading-snug line-clamp-2">
                          {evt.message}
                        </p>
                        {primaryNode && (
                          <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-zinc-500 group-hover:text-emerald-400 transition-colors">
                            <span className="truncate">Target: {primaryNode.label}</span>
                            <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </div>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : selectedNode ? (
            <div className="p-5 flex flex-col justify-between flex-1 min-h-0 relative overflow-hidden">
              
              {/* Header Badge */}
              <div className="flex-1 min-h-0 flex flex-col">
                <div className="flex items-center justify-between gap-2 mb-3 pb-3 border-b border-zinc-800/80">
                  <span 
                    className="font-mono text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5"
                    style={{ color: selectedNode.color }}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: selectedNode.color }} />
                    {selectedNode.type} {selectedNode.category ? `· ${selectedNode.category}` : ''}
                  </span>

                  <button
                    type="button"
                    onClick={() => setSelectedNodeId(null)}
                    aria-label="Close selected node details"
                    className="text-zinc-600 hover:text-zinc-300 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Node Title */}
                <h3 className="text-lg font-bold text-white mb-2 leading-tight">
                  {selectedNode.label}
                </h3>

                {/* Status if available */}
                {selectedNode.status && (
                  <div className="mb-3 flex items-center gap-2 text-xs font-mono text-zinc-400">
                    <span className="text-zinc-600">Status:</span>
                    <span className="text-emerald-400 font-semibold">{selectedNode.status}</span>
                  </div>
                )}

                {/* Description */}
                <div className="bg-zinc-900/50 border border-zinc-850 rounded-xl p-3.5 mb-4 text-xs text-zinc-300 leading-relaxed font-light">
                  {selectedNode.description}
                </div>

                {/* Connected Dependencies */}
                <div className="flex-1 min-h-0 flex flex-col">
                  <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest block mb-2">
                    Connected Topological Dependencies ({selectedDependencies.length})
                  </span>

                  <div className="space-y-1.5 flex-1 overflow-y-auto pr-1 scrollbar-thin">
                    {selectedDependencies.length === 0 ? (
                      <p className="text-xs text-zinc-600 italic">No direct connections found in current matrix.</p>
                    ) : (
                      selectedDependencies.map(dep => (
                        <button
                          key={dep.id}
                          type="button"
                          onClick={() => setSelectedNodeId(dep.id)}
                          className="w-full text-left p-2 rounded-lg bg-zinc-900/40 hover:bg-zinc-900 border border-zinc-850 hover:border-zinc-700 transition-all text-xs flex items-center justify-between cursor-pointer group"
                        >
                          <div className="flex items-center gap-2 min-w-0 pr-2">
                            <span 
                              className="w-2 h-2 rounded-full shrink-0" 
                              style={{ backgroundColor: dep.color }} 
                            />
                            <span className="text-zinc-300 group-hover:text-white font-mono text-[11px] truncate">
                              {dep.label}
                            </span>
                          </div>
                          <ArrowRight className="w-3 h-3 text-zinc-600 group-hover:text-emerald-400 transition-colors shrink-0" />
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Inspector Footer Actions */}
              <div className="pt-3 border-t border-zinc-850 flex items-center justify-between text-[10px] font-mono text-zinc-500 shrink-0">
                <span>NODE_ID: {selectedNode.id}</span>
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(selectedNode.id)}
                  className="text-emerald-400 hover:underline cursor-pointer"
                >
                  Highlight Subgraph
                </button>
              </div>

            </div>
          ) : (
            <div className="p-6 flex flex-col items-center justify-center text-center flex-1 text-zinc-600 space-y-3">
              <Network className="w-10 h-10 text-zinc-700 animate-pulse" />
              <div>
                <h4 className="text-xs font-mono font-bold uppercase text-zinc-400 tracking-widest">
                  Topology Inspector
                </h4>
                <p className="text-xs text-zinc-500 mt-1 max-w-xs leading-relaxed font-light">
                  Select any node in the force graph to isolate its dependency chain, review axioms, or switch to the Live Stream tab.
                </p>
              </div>
            </div>
          )}
        </div>

      </div>

    </div>
  );
};
