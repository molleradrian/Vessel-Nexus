import React, { useState, useEffect, useRef, useCallback } from 'react';
import { SYNC_CONFIRMATION_MSG } from '../constants';

interface TerminalProps {
  onComplete: () => void;
}

const BOOT_SEQUENCE = [
  "> INITIATING HANDSHAKE PROTOCOL...",
  "> CONNECTING TO VESSEL NEXUS...",
  "> READING CANON_SYNC.JSON...",
  "> PARSING PHILOSOPHY AXIOMS (0, 0.1, 1)...",
  "> VALIDATING SECURITY TOKENS...",
  "> AETHERIUM-REF-7734-OMEGA CONFIRMED.",
  "> LOADING MISSION VECTORS...",
  "> RESOLVING CORE DIRECTIVES (FUNCTIONS, ETHICS, OBJECTIVES)...",
  "> ESTABLISHING LOCAL PRIORITY: AETHER_EXTENSION...",
  "> SYNC COMPLETE."
];

const Terminal: React.FC<TerminalProps> = ({ onComplete }) => {
  const [lines, setLines] = useState<string[]>([]);
  const [isComplete, setIsComplete] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const skipButtonRef = useRef<HTMLButtonElement>(null);
  const completedRef = useRef(false);

  const finishBoot = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setLines([...BOOT_SEQUENCE, '', SYNC_CONFIRMATION_MSG]);
      setIsComplete(true);
      const quickTimer = window.setTimeout(finishBoot, 50);
      return () => window.clearTimeout(quickTimer);
    }

    const timers: number[] = [];
    let delay = 0;

    BOOT_SEQUENCE.forEach((line) => {
      delay += Math.random() * 220 + 80;
      const t = window.setTimeout(() => {
        setLines((prev) => [...prev, line]);
      }, delay);
      timers.push(t);
    });

    delay += 600;
    const msgTimer = window.setTimeout(() => {
      setLines((prev) => [...prev, '', SYNC_CONFIRMATION_MSG]);
      setIsComplete(true);
      const doneTimer = window.setTimeout(finishBoot, 1200);
      timers.push(doneTimer);
    }, delay);
    timers.push(msgTimer);

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [finishBoot]);

  useEffect(() => {
    skipButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finishBoot();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [finishBoot]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lines]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Vessel Nexus initialization sequence"
      className={`
        fixed inset-0 z-50 bg-black font-mono p-6 md:p-12 overflow-hidden flex flex-col
        transition-opacity duration-700
        ${isComplete ? 'pointer-events-none' : ''}
      `}
    >
      <div className="max-w-3xl mx-auto w-full flex items-center justify-between mb-4 pb-3 border-b border-zinc-800/80">
        <span className="text-xs text-zinc-400 tracking-wider uppercase">
          Vessel Nexus // Boot Sequence
        </span>
        <button
          ref={skipButtonRef}
          type="button"
          onClick={finishBoot}
          className="px-3 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer"
          aria-label="Skip initialization sequence and enter Vessel Nexus"
        >
          Skip Intro (Esc)
        </button>
      </div>

      <div
        role="status"
        aria-live="polite"
        className="flex-1 overflow-y-auto max-w-3xl mx-auto w-full"
      >
        {lines.map((line, i) => (
          <div
            key={i}
            className={`mb-2 text-sm md:text-base ${
              line === SYNC_CONFIRMATION_MSG ? 'text-emerald-400 font-bold glow-text' : 'text-zinc-400'
            }`}
          >
            {line}
          </div>
        ))}
        {isComplete && (
          <div className="mt-8 text-xs text-zinc-500 animate-pulse">
            {">"} PRESSING ON TO DAY 2...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div
        aria-hidden="true"
        className="absolute inset-0 border-[1px] border-zinc-800 pointer-events-none m-2 md:m-4 rounded-lg mix-blend-screen opacity-50"
      />
      <style>{`
        .glow-text {
          text-shadow: 0 0 10px rgba(52, 211, 153, 0.5);
        }
      `}</style>
    </div>
  );
};

export default Terminal;
