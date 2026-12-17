import React, { useState, useEffect, useRef } from 'react';
import { 
  MessageSquare, 
  BrainCircuit, 
  Sparkles, 
  Cpu, 
  Send, 
  Trash2, 
  Play, 
  Lightbulb, 
  AlertTriangle, 
  Wand2, 
  HelpCircle,
  Clock,
  Code,
  Compass,
  Zap,
  ChevronRight,
  Loader2,
  Target,
  CheckCircle2,
  ShieldCheck,
  Layers,
  FileCheck,
  Database
} from 'lucide-react';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp
} from 'firebase/firestore';
import { CANON_DATA } from '../constants';
import {
  db,
  handleFirestoreError,
  OperationType,
  BLUEPRINT_LIMITS,
  sanitizeString,
  sanitizeId
} from '../firebase';
import { useFirebase } from '../contexts/FirebaseContext';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

interface DirectiveExecutionPhase {
  id: string;
  name: string;
  status: 'pending' | 'active' | 'completed';
  metrics: string;
  deltaResonance: string;
}

interface AutonomousExecResult {
  executionId: string;
  directive: string;
  phases: DirectiveExecutionPhase[];
  summary: string;
  canonToken: string;
  coherenceScore: number;
  harmonicResonance: string;
  mode: string;
}

export interface AetheriumCoreAIProps {
  initialDirective?: {
    title: string;
    category?: string;
    description?: string;
    parameters?: any;
  } | null;
  onAddLog?: (type: 'system' | 'action' | 'phase' | 'view', message: string, code?: string) => void;
}

const PERSONA_PRESETS = [
  {
    id: 'aetherium_advisor',
    name: 'Aetherium Tactical Advisor',
    roleLabel: 'Tactical & Operational Guide',
    desc: 'Analyzes high-leverage vectors, timelines, and structures for Project Emergence.',
    instruction: 'You are the Aetherium Tactical Advisor, an elite guidance intelligence specializing in Project Emergence, mission vectors, and Day 2 high-leverage actions. Keep your feedback precise, highly structured, and written in a concise, future-focused tactical vibe.'
  },
  {
    id: 'philosophy_synthesis',
    name: 'Emergence Philosopher',
    roleLabel: 'Ideation & Philosophical Blueprinting',
    desc: 'Decomposes deep philosophical questions, intent alignment, and systemic harmony.',
    instruction: 'You are the Emergence Philosopher. Your goal is to dissect complex ideas through the lens of intent alignment, collective emergence, and aetherium structures. Deliver deeply insightful, beautiful, yet readable prose with elegant logical breakdowns.'
  },
  {
    id: 'technical_scribe',
    name: 'Scribe Node-900',
    roleLabel: 'Technical Scribe & Synthesizer',
    desc: 'Generates rigorous schemas, refactoring rules, and algorithmic matrices.',
    instruction: 'You are the Tech Scribe Node-900. You write perfectly optimized, clean code, telemetry templates, and architectural diagrams. Respond with flawless structural clarity and code blocks where helpful.'
  }
];

const SUGGESTED_PROMPTS = [
  {
    title: "Project Emergence Sync",
    prompt: "How can we safely bridge the current mission vectors with Day 2 high-leverage plans?",
    icon: Compass
  },
  {
    title: "Philosophical Synthesis",
    prompt: "Decompose the core dualities of collective emergence relative to technological sovereignty.",
    icon: Lightbulb
  },
  {
    title: "Architectural Schema",
    prompt: "Generate a robust Typescript interface representing the Aetherium energy matrix telemetry.",
    icon: Code
  }
];

export const AetheriumCoreAI: React.FC<AetheriumCoreAIProps> = ({
  initialDirective,
  onAddLog
}) => {
  const [activeTab, setActiveTab] = useState<'autonomous' | 'chat' | 'thinking'>('autonomous');
  
  // Autonomous Directive Execution States
  const allCanonDirectives = [
    ...CANON_DATA.directives.primary_functions,
    ...CANON_DATA.directives.ethical_guidelines,
    ...CANON_DATA.directives.long_term_objectives
  ];

  const [selectedDirective, setSelectedDirective] = useState<{
    title: string;
    category: string;
    description: string;
    parameters?: any;
  }>(initialDirective || {
    title: allCanonDirectives[0].title,
    category: allCanonDirectives[0].category,
    description: allCanonDirectives[0].description
  });

  const [execLoading, setExecLoading] = useState(false);
  const [execStep, setExecStep] = useState<number>(0);
  const [execResult, setExecResult] = useState<AutonomousExecResult | null>(null);
  const [execError, setExecError] = useState<string | null>(null);
  const [hasCommittedToLog, setHasCommittedToLog] = useState<boolean>(false);

  const { user, authReady, signInWithGoogle } = useFirebase();
  const [archivedExecutions, setArchivedExecutions] = useState<Array<{
    id: string;
    executionId: string;
    directiveTitle: string;
    directiveCategory: string;
    summary: string;
    canonToken: string;
    coherenceScore: number;
    harmonicResonance: string;
    mode: string;
  }>>([]);
  const [archiveSaving, setArchiveSaving] = useState(false);

  // Live Firestore subscription for Autonomous Directive Executions (only when authenticated)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setArchivedExecutions([]);
      return;
    }

    const colPath = `users/${user.uid}/directive_executions`;
    const execQuery = query(
      collection(db, 'users', user.uid, 'directive_executions'),
      where('userId', '==', user.uid),
      limit(25)
    );

    const unsubscribe = onSnapshot(
      execQuery,
      (snapshot) => {
        const items = snapshot.docs
          .map((docSnap) => {
            const data = docSnap.data();
            const createdMs = typeof data.createdAt?.toMillis === 'function' ? data.createdAt.toMillis() : 0;
            return {
              id: docSnap.id,
              executionId: String(data.executionId || docSnap.id),
              directiveTitle: String(data.directiveTitle || ''),
              directiveCategory: String(data.directiveCategory || ''),
              summary: String(data.summary || ''),
              canonToken: String(data.canonToken || ''),
              coherenceScore: Number(data.coherenceScore ?? 0),
              harmonicResonance: String(data.harmonicResonance || ''),
              mode: String(data.mode || ''),
              _createdMs: createdMs,
            };
          })
          .sort((a, b) => b._createdMs - a._createdMs)
          .slice(0, 10)
          .map(({ _createdMs, ...rest }) => rest);
        setArchivedExecutions(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, colPath);
      }
    );

    return () => unsubscribe();
  }, [authReady, user]);

  // Sync incoming external directive trigger
  useEffect(() => {
    if (initialDirective) {
      setSelectedDirective({
        title: initialDirective.title,
        category: initialDirective.category || 'Operational',
        description: initialDirective.description || '',
        parameters: initialDirective.parameters
      });
      setActiveTab('autonomous');
      setExecResult(null);
      setExecStep(0);
      setHasCommittedToLog(false);
    }
  }, [initialDirective]);

  // Chat States
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [selectedPersona, setSelectedPersona] = useState(PERSONA_PRESETS[0]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Think States
  const [intelPrompt, setIntelPrompt] = useState('');
  const [useHighThinking, setUseHighThinking] = useState(true);
  const [intelResult, setIntelResult] = useState<string | null>(null);
  const [intelLoading, setIntelLoading] = useState(false);
  const [intelError, setIntelError] = useState<string | null>(null);
  const [thinkingStages, setThinkingStages] = useState<string[]>([]);

  // Scroll to bottom of chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  // Load initial welcome message based on selected persona
  useEffect(() => {
    if (chatMessages.length === 0) {
      setChatMessages([
        {
          role: 'assistant',
          content: `Vessel interface connected. I am active as the [${selectedPersona.name}]. Specify your coordinates, query vector, or simulation challenge.`,
          timestamp: new Date()
        }
      ]);
    }
  }, [selectedPersona]);

  // Execute Autonomous Directive Pipeline
  const handleExecuteDirective = async () => {
    if (!selectedDirective.title || execLoading) return;

    setExecLoading(true);
    setExecError(null);
    setExecResult(null);
    setExecStep(1);
    setHasCommittedToLog(false);

    if (onAddLog) {
      onAddLog('action', `Initiating autonomous directive pipeline for "${selectedDirective.title}"`, 'EXEC_START');
    }

    // Step simulation timers for visual progress while server processes
    const stepTimer1 = setTimeout(() => setExecStep(2), 600);
    const stepTimer2 = setTimeout(() => setExecStep(3), 1300);
    const stepTimer3 = setTimeout(() => setExecStep(4), 2000);

    try {
      const res = await fetch('/api/gemini/exec', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          directiveTitle: selectedDirective.title,
          directiveCategory: selectedDirective.category,
          description: selectedDirective.description,
          parameters: selectedDirective.parameters || {
            nominalDepth: '4.2m',
            harmonicFrequency: '426.88 Hz',
            axiom: '1+1=1',
            targetDate: 'May 14, 2026'
          }
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Server rejected autonomous directive execution.');
      }

      setExecStep(5);
      setExecResult(data);

      // Persist execution certificate to Firestore if signed in with verified email
      if (user && user.emailVerified) {
        const execId = sanitizeId(data.executionId, 'EXEC');
        const docPath = `users/${user.uid}/directive_executions/${execId}`;
        setArchiveSaving(true);
        try {
          const clampedCoherence = Math.min(100, Math.max(0, Number(data.coherenceScore ?? 99.8)));
          await setDoc(doc(db, 'users', user.uid, 'directive_executions', execId), {
            userId: user.uid,
            executionId: execId,
            directiveTitle: sanitizeString(selectedDirective.title, BLUEPRINT_LIMITS.DIRECTIVE_TITLE_MAX_LENGTH, 'Directive'),
            directiveCategory: sanitizeString(selectedDirective.category, BLUEPRINT_LIMITS.DIRECTIVE_CATEGORY_MAX_LENGTH, 'Operational'),
            summary: sanitizeString(data.summary, BLUEPRINT_LIMITS.SUMMARY_MAX_LENGTH, 'Execution verified.'),
            canonToken: sanitizeId(data.canonToken, 'CANON').slice(0, BLUEPRINT_LIMITS.CANON_TOKEN_MAX_LENGTH),
            coherenceScore: clampedCoherence,
            harmonicResonance: sanitizeString(data.harmonicResonance, BLUEPRINT_LIMITS.HARMONIC_RESONANCE_MAX_LENGTH, '426.88 Hz'),
            mode: sanitizeString(data.mode, BLUEPRINT_LIMITS.MODE_MAX_LENGTH, 'sovereign_local'),
            createdAt: serverTimestamp(),
          });
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.CREATE, docPath);
        } finally {
          setArchiveSaving(false);
        }
      }

      if (onAddLog) {
        onAddLog(
          'phase',
          `Directive "${selectedDirective.title}" executed · Token: ${data.canonToken} · Coherence: ${data.coherenceScore}%`,
          data.canonToken
        );
      }
    } catch (err: any) {
      console.error(err);
      setExecError(err.message || 'Execution failed on sovereign node.');
    } finally {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      clearTimeout(stepTimer3);
      setExecLoading(false);
    }
  };

  const handleCommitToSystemLog = () => {
    if (!execResult || hasCommittedToLog || !onAddLog) return;
    onAddLog(
      'system',
      `CANON_COMMIT_LOG: ${execResult.directive} sealed under ${execResult.canonToken} (${execResult.harmonicResonance})`,
      'CANON_SEAL'
    );
    setHasCommittedToLog(true);
  };

  const handleDeleteArchivedExecution = async (execId: string) => {
    if (!user) return;
    const docPath = `users/${user.uid}/directive_executions/${execId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'directive_executions', execId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  };

  // Submit Convo Message
  const handleSendChatMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || chatLoading) return;

    const userMsg: ChatMessage = {
      role: 'user',
      content: inputText.trim(),
      timestamp: new Date()
    };

    setChatMessages(prev => [...prev, userMsg]);
    setInputText('');
    setChatLoading(true);
    setChatError(null);

    try {
      const chatHistory = chatMessages.map(m => ({
        role: m.role,
        content: m.content
      }));

      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: userMsg.content,
          history: chatHistory,
          systemInstruction: selectedPersona.instruction,
          modelName: 'gemini-4-hydrogen'
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Server rejected communication protocol.');
      }

      setChatMessages(prev => [...prev, {
        role: 'assistant',
        content: data.text,
        timestamp: new Date()
      }]);
    } catch (err: any) {
      console.error(err);
      setChatError(err.message || 'Failed to dispatch vector packet to server.');
    } finally {
      setChatLoading(false);
    }
  };

  // Submit Complex Synthesis Vector (Think Core)
  const handleIntelSynthesis = async (presetPrompt?: string) => {
    const promptToSend = presetPrompt || intelPrompt;
    if (!promptToSend.trim() || intelLoading) return;

    if (presetPrompt) {
      setIntelPrompt(presetPrompt);
    }

    setIntelLoading(true);
    setIntelResult(null);
    setIntelError(null);
    setThinkingStages([]);

    const stages = [
      "ESTABLISHING HIGH-REASONING LOGIC GRID ON VERTEX-7...",
      "ACQUIRING COGNITIVE COMPASS TOPO-MAP...",
      "RECURSIVELY DECOMPOSING SYSTEMIC CONSTRAINTS...",
      "ALIGNING MATRIX INTENT COEFFICIENTS..."
    ];

    let stageIdx = 0;
    const interval = setInterval(() => {
      if (stageIdx < stages.length) {
        setThinkingStages(prev => [...prev, stages[stageIdx]]);
        stageIdx++;
      } else {
        clearInterval(interval);
      }
    }, 1200);

    try {
      const res = await fetch('/api/gemini/intel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          prompt: promptToSend.trim(),
          useHighThinking,
          systemInstruction: "You are the primary Aetherium Logic Core executing high-intelligence deep reasoning. Produce complex, bullet-proof strategic breakdowns with beautiful and precise vocabulary."
        })
      });

      clearInterval(interval);
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Cognitive sub-routine crashed on build server.');
      }

      setThinkingStages(prev => [...prev, "SYNTHESIS SYNAPSE FIRED SUCCESSFULLY. PRINTING BLUEPRINT:"]);
      setIntelResult(data.text);
    } catch (err: any) {
      clearInterval(interval);
      console.error(err);
      setIntelError(err.message || 'Intel query vector timed out or failed to resolve.');
    } finally {
      setIntelLoading(false);
    }
  };

  const clearChat = () => {
    setChatMessages([
      {
        role: 'assistant',
        content: `Conversation loop recycled. Ready for pristine inputs under Preset [${selectedPersona.name}].`,
        timestamp: new Date()
      }
    ]);
    setChatError(null);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-zinc-900/60 to-violet-950/20 border border-zinc-800 rounded-2xl p-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 p-6 opacity-5 pointer-events-none">
          <BrainCircuit className="size-48 text-violet-500" />
        </div>
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1">
            <span className="text-[10px] font-mono text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
              AETHERIUM INTELLIGENCE MATRIX · GEMINI 3.8 FLASH ENGINE
            </span>
            <h2 className="text-2xl font-bold font-mono tracking-tight text-white">
              Aetherium Core AI & Autonomous Directive Dispatch
            </h2>
            <p className="text-zinc-400 text-sm max-w-2xl leading-relaxed">
              Execute multi-phase autonomous mission directives against the Aetherium Canon, conduct multi-turn tactical alignment 
              consultations, or engage high-reasoning axiomatic thinking nodes.
            </p>
          </div>

          {/* Three Mode Navigation Switcher */}
          <div className="flex bg-zinc-950 border border-zinc-800 p-1 rounded-xl shrink-0 select-none overflow-x-auto">
            <button
              onClick={() => setActiveTab('autonomous')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-mono text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'autonomous' 
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.15)]' 
                  : 'text-zinc-500 hover:text-zinc-300 border border-transparent'
              }`}
            >
              <Target className="size-3.5 text-emerald-400" />
              <span>AUTONOMOUS_EXEC</span>
            </button>

            <button
              onClick={() => setActiveTab('chat')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-mono text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'chat' 
                  ? 'bg-violet-500/10 text-violet-400 border border-violet-500/30 shadow-[0_0_12px_rgba(139,92,246,0.15)]' 
                  : 'text-zinc-500 hover:text-zinc-300 border border-transparent'
              }`}
            >
              <MessageSquare className="size-3.5 text-violet-400" />
              <span>TACTICAL_CHAT</span>
            </button>

            <button
              onClick={() => setActiveTab('thinking')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-mono text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'thinking' 
                  ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 shadow-[0_0_12px_rgba(6,182,212,0.15)]' 
                  : 'text-zinc-500 hover:text-zinc-300 border border-transparent'
              }`}
            >
              <Cpu className="size-3.5 text-cyan-400" />
              <span>DEEP_THINK_CORE</span>
            </button>
          </div>
        </div>
      </div>

      {/* TAB 1: AUTONOMOUS DIRECTIVE EXECUTION PIPELINE */}
      {activeTab === 'autonomous' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Directive Selection & Parameter Configuration */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-mono font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-2">
                  <Target className="size-4 text-emerald-400" />
                  Directive Ingestion Target
                </h3>
                <span className="text-[10px] font-mono text-zinc-500">LAW: 1+1=1</span>
              </div>

              {/* Directive Preset Picker */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  Select Canon Directive
                </label>
                <select
                  value={selectedDirective.title}
                  onChange={(e) => {
                    const found = allCanonDirectives.find(d => d.title === e.target.value);
                    if (found) {
                      setSelectedDirective({
                        title: found.title,
                        category: found.category,
                        description: found.description
                      });
                      setExecResult(null);
                      setExecStep(0);
                    }
                  }}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg p-2.5 text-xs font-mono text-zinc-200 outline-none focus:border-emerald-500/50 cursor-pointer"
                >
                  {allCanonDirectives.map((d, i) => (
                    <option key={i} value={d.title}>
                      [{d.category.toUpperCase()}] {d.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Directive Info Card */}
              <div className="bg-zinc-950/60 border border-zinc-850 rounded-lg p-4 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-emerald-400 font-bold uppercase">{selectedDirective.category}</span>
                  <span className="text-zinc-500">AETHERIUM_PROTOCOL</span>
                </div>
                <h4 className="text-sm font-bold text-white font-mono">{selectedDirective.title}</h4>
                <p className="text-xs text-zinc-400 leading-relaxed font-sans">{selectedDirective.description}</p>
              </div>

              {/* Execution Constraints */}
              <div className="space-y-2 pt-2 border-t border-zinc-800/80 font-mono text-xs">
                <div className="text-[10px] text-zinc-500 uppercase tracking-wider">Mission Constraints</div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="bg-zinc-950/40 p-2 rounded border border-zinc-850">
                    <span className="text-zinc-500 block text-[9px]">TARGET DROP</span>
                    <span className="text-zinc-300 font-bold">Utopia Planitia</span>
                  </div>
                  <div className="bg-zinc-950/40 p-2 rounded border border-zinc-850">
                    <span className="text-zinc-500 block text-[9px]">TARGET DEPTH</span>
                    <span className="text-emerald-400 font-bold">4.20 m Nominal</span>
                  </div>
                  <div className="bg-zinc-950/40 p-2 rounded border border-zinc-850">
                    <span className="text-zinc-500 block text-[9px]">RESONANCE LOCK</span>
                    <span className="text-cyan-400 font-bold">426.88 Hz</span>
                  </div>
                  <div className="bg-zinc-950/40 p-2 rounded border border-zinc-850">
                    <span className="text-zinc-500 block text-[9px]">CANON AXIOM</span>
                    <span className="text-purple-400 font-bold">1 + 1 = 1</span>
                  </div>
                </div>
              </div>

              {/* Trigger Button */}
              <button
                onClick={handleExecuteDirective}
                disabled={execLoading}
                className="w-full py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-zinc-800 text-zinc-950 font-bold font-mono text-xs flex items-center justify-center gap-2 transition-all shadow-[0_0_15px_rgba(16,185,129,0.25)] cursor-pointer disabled:cursor-not-allowed"
              >
                {execLoading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>SYNTHESIZING PIPELINE EXECUTION...</span>
                  </>
                ) : (
                  <>
                    <Play className="size-4" />
                    <span>DISPATCH & EXECUTE AUTONOMOUS DIRECTIVE</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right Column: Multi-Phase Execution Telemetry Stream */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-5 space-y-6">
              <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
                <div className="flex items-center gap-2 font-mono text-xs">
                  <Zap className="size-4 text-emerald-400" />
                  <span className="text-white font-bold uppercase">Autonomous Execution Pipeline</span>
                </div>
                <div className="flex items-center gap-2 font-mono text-[10px]">
                  <span className="text-zinc-500">MODE:</span>
                  <span className="text-emerald-400 font-bold">
                    {execResult ? (execResult.mode === 'gemini_cloud' ? 'CLOUD_GEMINI_3.8' : 'LOCAL_SOVEREIGN') : (execLoading ? 'DISPATCHING' : 'READY')}
                  </span>
                </div>
              </div>

              {/* Execution Steps */}
              <div className="space-y-3 font-mono">
                {[
                  {
                    stepNum: 1,
                    id: "PHASE_01_INGEST",
                    name: "Axiomatic Ingestion & Semantic Grounding",
                    desc: "Deconstruct intent vector against Ground of Difference (Ψ₀) and verify 1+1=1 invariance.",
                    metrics: "Ψ₀ = 0.000 · Fluctuation ε = 0.100 · Coalescence = 1.000"
                  },
                  {
                    stepNum: 2,
                    id: "PHASE_02_VECTOR",
                    name: "Harmonic Vector Tuning & Orbital Phase Lock",
                    desc: "Calibrate trans-planetary acoustic frequency to 426.88 Hz null-harmonic baseline.",
                    metrics: "Base: 426.88 Hz · Phase Variance: 0.0012% · Lock: Absolute"
                  },
                  {
                    stepNum: 3,
                    id: "PHASE_03_REGOLITH",
                    name: "Utopia Planitia Substrate Model & Depth Calibration",
                    desc: "Simulate deceleration through Martian basalt/permafrost matrix to 4.2m anchor target.",
                    metrics: "Nominal Target: 4.2m · Substrate: Carbonized Silica 1.618kg"
                  },
                  {
                    stepNum: 4,
                    id: "PHASE_04_VERIFICATION",
                    name: "Sovereign Audit & Cryptographic Canon Commit",
                    desc: "Compile immutable verification token and commit execution state to sovereign memory.",
                    metrics: "Verification Hash: 0x8a4f91...e2 · Coherence: 99.8%"
                  }
                ].map((phase) => {
                  const isDone = execStep > phase.stepNum || execResult !== null;
                  const isCurrent = execStep === phase.stepNum && execLoading;
                  
                  return (
                    <div
                      key={phase.id}
                      className={`p-3.5 rounded-lg border transition-all ${
                        isDone 
                          ? 'bg-zinc-950/80 border-emerald-500/30' 
                          : isCurrent 
                            ? 'bg-emerald-500/5 border-emerald-500/50 shadow-[0_0_12px_rgba(16,185,129,0.1)]'
                            : 'bg-zinc-950/30 border-zinc-850 opacity-60'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                          {isDone ? (
                            <CheckCircle2 className="size-4 text-emerald-400" />
                          ) : isCurrent ? (
                            <Loader2 className="size-4 text-emerald-400 animate-spin" />
                          ) : (
                            <div className="size-4 rounded-full border border-zinc-700 flex items-center justify-center text-[9px] text-zinc-500">
                              {phase.stepNum}
                            </div>
                          )}
                          <span className={`text-xs font-bold ${isDone ? 'text-zinc-200' : isCurrent ? 'text-emerald-400' : 'text-zinc-400'}`}>
                            {phase.name}
                          </span>
                        </div>
                        <span className="text-[10px] text-zinc-500">
                          {isDone ? 'COMPLETE' : isCurrent ? 'EXECUTING' : 'QUEUED'}
                        </span>
                      </div>

                      <p className="text-[11px] text-zinc-400 font-sans pl-6">{phase.desc}</p>
                      
                      {isDone && (
                        <div className="mt-2 pl-6 text-[10px] text-emerald-400/90 flex items-center justify-between border-t border-zinc-800/60 pt-1.5">
                          <span>{phase.metrics}</span>
                          <span className="text-emerald-500 font-bold">+0.42 Hz Resonance</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Error Display */}
              {execError && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-xs font-mono flex items-center gap-2">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>Execution Fault: {execError}</span>
                </div>
              )}

              {/* Execution Result Summary & Canon Commit Actions */}
              {execResult && (
                <div className="bg-zinc-950 border border-emerald-500/40 rounded-xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                    <div>
                      <div className="text-[10px] font-mono text-emerald-400 uppercase tracking-widest font-bold">
                        EXECUTION CERTIFICATE VERIFIED {archiveSaving ? '· ARCHIVING...' : user ? '· SYNCED TO FIRESTORE' : ''}
                      </div>
                      <div className="text-sm font-bold text-white font-mono mt-0.5">
                        Token: {execResult.canonToken}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 font-mono text-xs">
                      <div>
                        <span className="text-zinc-500 text-[9px] block uppercase">COHERENCE</span>
                        <span className="text-emerald-400 font-bold">{execResult.coherenceScore}%</span>
                      </div>
                      <div className="h-6 w-[1px] bg-zinc-800" />
                      <div>
                        <span className="text-zinc-500 text-[9px] block uppercase">HARMONIC</span>
                        <span className="text-cyan-400 font-bold">{execResult.harmonicResonance}</span>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-300 leading-relaxed font-sans">
                    {execResult.summary}
                  </p>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[10px] font-mono text-zinc-500">
                      ID: {execResult.executionId} · Axiom 1+1=1 Invariant
                    </span>

                    <button
                      onClick={handleCommitToSystemLog}
                      disabled={hasCommittedToLog}
                      className={`px-3.5 py-1.5 rounded-lg font-mono text-xs flex items-center gap-2 transition-all cursor-pointer ${
                        hasCommittedToLog
                          ? 'bg-zinc-800 text-zinc-500 border border-zinc-700 cursor-default'
                          : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                      }`}
                    >
                      <ShieldCheck className="size-3.5" />
                      <span>{hasCommittedToLog ? 'COMMITTED TO EVENT LOG' : 'COMMIT TO SYSTEM EVENT LOG'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Cloud Directive Execution Archive (Firestore) */}
              <div className="pt-4 border-t border-zinc-800/80 space-y-3">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-zinc-300 font-bold flex items-center gap-2 uppercase tracking-wider">
                    <Database className="size-3.5 text-emerald-400" />
                    Firestore Execution Archive
                  </span>
                  {!user && (
                    <button
                      onClick={() => void signInWithGoogle()}
                      className="text-[11px] text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
                    >
                      Sign in to persist runs
                    </button>
                  )}
                </div>

                {user ? (
                  archivedExecutions.length === 0 ? (
                    <p className="text-xs text-zinc-500 font-mono">
                      No archived directive executions yet. Execute a directive above to save to Firestore.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {archivedExecutions.map((item) => (
                        <div
                          key={item.id}
                          className="bg-zinc-950/70 border border-zinc-800 rounded-lg p-3 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 font-mono text-[11px]">
                              <span className="text-emerald-400 font-bold">{item.canonToken}</span>
                              <span className="text-zinc-600">·</span>
                              <span className="text-zinc-200 font-semibold truncate">{item.directiveTitle}</span>
                            </div>
                            <p className="text-xs text-zinc-400 line-clamp-2">{item.summary}</p>
                          </div>
                          <button
                            onClick={() => void handleDeleteArchivedExecution(item.id)}
                            className="p-1.5 text-zinc-500 hover:text-red-400 transition-colors shrink-0 cursor-pointer"
                            title="Delete archived execution"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  <p className="text-xs text-zinc-500 font-mono">
                    Sign in with Google to sync autonomous directive certificates across devices.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CONVERSATIONAL CHATBOT */}
      {activeTab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          {/* Preset Selector Panel */}
          <div className="space-y-4 bg-zinc-900/30 border border-zinc-800/80 p-5 rounded-2xl backdrop-blur-sm">
            <h3 className="text-xs font-bold text-zinc-400 font-mono uppercase tracking-wider flex items-center gap-1.5">
              <Wand2 className="size-4 text-violet-400" />
              AI Presets
            </h3>
            <p className="text-[11px] text-zinc-500 leading-relaxed font-mono">
              Adjusting context injection structures re-weights system boundaries for alignment simulation:
            </p>

            <div className="space-y-2.5 pt-2">
              {PERSONA_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => {
                    setSelectedPersona(preset);
                    clearChat();
                  }}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all flex flex-col gap-1 cursor-pointer ${
                    selectedPersona.id === preset.id
                      ? 'border-violet-500/40 bg-violet-500/[0.03]'
                      : 'border-zinc-850 bg-zinc-950/20 hover:border-zinc-800 hover:bg-zinc-900/20'
                  }`}
                >
                  <span className={`text-xs font-bold font-mono ${selectedPersona.id === preset.id ? 'text-violet-400' : 'text-zinc-300'}`}>
                    {preset.name}
                  </span>
                  <span className="text-[9px] text-zinc-500 font-mono tracking-wider uppercase">
                    {preset.roleLabel}
                  </span>
                  <span className="text-[11px] text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                    {preset.desc}
                  </span>
                </button>
              ))}
            </div>

            <button
              onClick={clearChat}
              className="w-full mt-4 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-zinc-800 bg-zinc-950/40 text-xs font-mono text-zinc-400 hover:text-white hover:border-zinc-700 transition cursor-pointer"
            >
              <Trash2 className="size-3.5" />
              <span>CLEAR RECURRENT BUFFER</span>
            </button>
          </div>

          {/* Active Chat Conversation Feed */}
          <div className="lg:col-span-3 bg-zinc-900/30 border border-zinc-800/80 rounded-2xl flex flex-col h-[580px] backdrop-blur-sm overflow-hidden">
            {/* Persona Status Bar */}
            <div className="px-5 py-3 border-b border-zinc-800/60 bg-zinc-950/40 flex items-center justify-between text-xs font-mono">
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-zinc-300 font-bold">{selectedPersona.name}</span>
                <span className="text-zinc-650">·</span>
                <span className="text-zinc-500">Gemini 4 Hydrogen Uplink</span>
              </div>
              <span className="text-[10px] text-zinc-500">
                MESSAGES: {chatMessages.length}
              </span>
            </div>

            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 font-sans text-sm">
              {chatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-2 mb-1 text-[10px] font-mono text-zinc-500">
                    <span>{msg.role === 'user' ? 'OPERATOR' : selectedPersona.name.toUpperCase()}</span>
                    <span>·</span>
                    <span>{msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-violet-600/20 border border-violet-500/30 text-zinc-100'
                        : 'bg-zinc-950/60 border border-zinc-800 text-zinc-300'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>
                </div>
              ))}

              {chatLoading && (
                <div className="flex flex-col items-start space-y-1">
                  <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-500">
                    <span>SYNAPSE ACTIVE</span>
                  </div>
                  <div className="bg-zinc-950/60 border border-zinc-800 rounded-2xl px-4 py-3 text-zinc-400 text-xs font-mono flex items-center gap-2">
                    <Loader2 className="size-3.5 animate-spin text-violet-400" />
                    <span>Resolving token distribution vector...</span>
                  </div>
                </div>
              )}

              {chatError && (
                <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-3 rounded-xl text-xs font-mono flex items-center gap-2">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>{chatError}</span>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Input Bar */}
            <form onSubmit={handleSendChatMessage} className="p-4 border-t border-zinc-800/60 bg-zinc-950/40 flex gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Transmit intent, strategic question, or mathematical proof..."
                disabled={chatLoading}
                className="flex-1 bg-zinc-900/60 border border-zinc-700/80 rounded-xl px-4 py-2.5 text-xs text-zinc-200 placeholder-zinc-500 outline-none focus:border-violet-500/50 font-sans"
              />
              <button
                type="submit"
                disabled={chatLoading || !inputText.trim()}
                className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-800 text-white font-mono text-xs flex items-center gap-2 transition cursor-pointer disabled:cursor-not-allowed"
              >
                <Send className="size-3.5" />
                <span>SEND</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: HIGH-THINKING & REASONING CORE */}
      {activeTab === 'thinking' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <div className="bg-zinc-900/30 border border-zinc-800/80 p-5 rounded-2xl backdrop-blur-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-zinc-300 font-mono uppercase tracking-wider flex items-center gap-2">
                    <Cpu className="size-4 text-emerald-400" />
                    High-Reasoning Synthesis Vector
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-zinc-500">HIGH THINKING</span>
                    <button
                      onClick={() => setUseHighThinking(prev => !prev)}
                      className={`w-9 h-5 rounded-full transition-colors relative cursor-pointer ${
                        useHighThinking ? 'bg-emerald-500' : 'bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 size-4 bg-white rounded-full transition-transform ${
                          useHighThinking ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <textarea
                  rows={4}
                  value={intelPrompt}
                  onChange={(e) => setIntelPrompt(e.target.value)}
                  placeholder="Enter high-order query: e.g. 'Deconstruct the systemic invariants between the Utopia Planitia regolith descent and the 1+1=1 axiomatic philosophy...'"
                  disabled={intelLoading}
                  className="w-full bg-zinc-950/80 border border-zinc-750 rounded-xl p-3.5 text-xs text-zinc-200 placeholder-zinc-500 outline-none focus:border-emerald-500/50 font-mono"
                />

                <div className="flex justify-end">
                  <button
                    onClick={() => handleIntelSynthesis()}
                    disabled={intelLoading || !intelPrompt.trim()}
                    className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-zinc-800 text-zinc-950 font-bold font-mono text-xs flex items-center gap-2 transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    {intelLoading ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        <span>SYNTHESIZING...</span>
                      </>
                    ) : (
                      <>
                        <Play className="size-3.5" />
                        <span>ENGAGE THINKING SYNAPSE</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Seed Prompts */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {SUGGESTED_PROMPTS.map((seed, idx) => {
                  const SeedIcon = seed.icon;
                  return (
                    <button
                      key={idx}
                      onClick={() => handleIntelSynthesis(seed.prompt)}
                      disabled={intelLoading}
                      className="p-3.5 rounded-xl border border-zinc-850 bg-zinc-950/20 hover:border-emerald-500/30 hover:bg-zinc-900/20 transition text-left space-y-1.5 focus:outline-none cursor-pointer"
                    >
                      <div className="p-1.5 bg-zinc-900 rounded-lg w-fit">
                        <SeedIcon className="size-3.5 text-emerald-400" />
                      </div>
                      <h4 className="text-xs font-bold text-white font-mono">{seed.title}</h4>
                      <p className="text-[10px] text-zinc-500 truncate" title={seed.prompt}>
                        {seed.prompt}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sidebar Blueprint Info */}
            <div className="bg-zinc-900/30 border border-zinc-800/80 p-5 rounded-2xl backdrop-blur-sm space-y-4">
              <h3 className="text-xs font-bold text-zinc-400 font-mono uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="size-4 text-emerald-400" />
                Thinking Blueprint Info
              </h3>
              <p className="text-[11px] text-zinc-500 leading-relaxed font-mono">
                The high reasoning configuration releases the intelligence boundary. The model allocates internal cognitive cycles to structure its logic before responding.
              </p>

              <div className="space-y-3 pt-2">
                <div className="flex gap-2.5 items-start text-[11px] font-mono">
                  <span className="text-emerald-400 shrink-0">✔</span>
                  <div>
                    <span className="block text-zinc-400 font-bold">Unbounded Reasoning</span>
                    <span className="block text-zinc-500">Allocates deep reasoning steps without output truncation.</span>
                  </div>
                </div>
                <div className="flex gap-2.5 items-start text-[11px] font-mono">
                  <span className="text-emerald-400 shrink-0">✔</span>
                  <div>
                    <span className="block text-zinc-400 font-bold">Absolute Alignment</span>
                    <span className="block text-zinc-500">Validates systemic harmony across the Aetherium Canon.</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Results/Thinking Logs View Stage */}
          {(intelLoading || intelResult || intelError) && (
            <div className="bg-zinc-900/30 border border-zinc-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
                <h3 className="text-xs font-bold text-white font-mono uppercase tracking-wider flex items-center gap-1.5">
                  <Zap className="size-4 text-emerald-400" />
                  Synthesis Registry Trace
                </h3>
                <span className="text-[9px] font-mono px-2 py-0.5 bg-zinc-800 rounded border border-zinc-700 text-zinc-400">
                  {intelLoading ? 'CALCULATING' : 'COMPLETE'}
                </span>
              </div>

              {thinkingStages.length > 0 && (
                <div className="bg-black/50 border border-zinc-850 p-4 rounded-xl font-mono text-[10px] space-y-1.5 text-zinc-500">
                  <div className="text-[9px] text-emerald-400/80 uppercase font-bold tracking-wider mb-2">TELEMETRY_THOUGHT_CHAIN:</div>
                  {thinkingStages.map((stage, idx) => (
                    <div key={idx} className="flex gap-2.5 items-center">
                      <ChevronRight className="size-3 text-emerald-500" />
                      <span className={idx === thinkingStages.length - 1 ? 'text-zinc-300' : ''}>{stage}</span>
                    </div>
                  ))}
                  {intelLoading && (
                    <div className="flex items-center gap-2 text-emerald-400 animate-pulse mt-1">
                      <Loader2 className="size-3 animate-spin text-emerald-400" />
                      <span>DEEP ANALYSIS IN PROGRESS...</span>
                    </div>
                  )}
                </div>
              )}

              {intelError && (
                <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-xl text-red-400 text-xs font-mono flex gap-2 items-start">
                  <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">SYSTEM VECTOR EXCURSION:</span>
                    <p className="text-zinc-300 font-sans mt-0.5">{intelError}</p>
                  </div>
                </div>
              )}

              {intelResult && (
                <div className="bg-zinc-950/60 border border-zinc-800 p-5 rounded-xl space-y-3 overflow-x-auto text-zinc-200">
                  <p className="whitespace-pre-wrap leading-relaxed font-sans text-xs sm:text-sm">{intelResult}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
export default AetheriumCoreAI;
