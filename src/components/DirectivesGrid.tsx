import React from 'react';
import { motion } from 'motion/react';
import { Directive } from '../types';
import { Shield, Zap, Target, Play, ChevronRight } from 'lucide-react';
import { TermTooltip } from './TermTooltip';

interface DirectivesGridProps {
  directives: {
    primary_functions: Directive[];
    ethical_guidelines: Directive[];
    long_term_objectives: Directive[];
  };
  onDispatchDirective?: (directive: Directive) => void;
}

// Function to replace known key terms with TermTooltip components
const renderTextWithTooltips = (text: string) => {
  const termsMap: Array<{ key: string; label: string }> = [
    { key: "1+1=1", label: "1+1=1" },
    { key: "aetherium", label: "Aetherium" },
    { key: "coalescence", label: "Coalescence" },
    { key: "sovereign integration", label: "Sovereign Integration" },
    { key: "utopia planitia", label: "Utopia Planitia" },
    { key: "ground of difference", label: "Ground of Difference" },
    { key: "sovereign node", label: "sovereign node" }
  ];

  let parts: Array<string | React.ReactNode> = [text];

  termsMap.forEach(({ key, label }) => {
    const newParts: Array<string | React.ReactNode> = [];
    parts.forEach(part => {
      if (typeof part !== 'string') {
        newParts.push(part);
        return;
      }

      const regex = new RegExp(`(${label})`, 'gi');
      const splits = part.split(regex);

      splits.forEach((split, idx) => {
        if (split.toLowerCase() === label.toLowerCase()) {
          newParts.push(
            <TermTooltip key={`${key}-${idx}`} termKey={key}>
              {split}
            </TermTooltip>
          );
        } else if (split) {
          newParts.push(split);
        }
      });
    });
    parts = newParts;
  });

  return parts;
};

const DirectiveCard: React.FC<{
  directive: Directive;
  index: number;
  onDispatch?: (directive: Directive) => void;
}> = ({ directive, index, onDispatch }) => {
  const getIcon = () => {
    switch (directive.category) {
      case 'Function': return <Zap className="w-4 h-4 text-[#10b981]" />;
      case 'Ethics': return <Shield className="w-4 h-4 text-[#d99b38]" />;
      case 'Objective': return <Target className="w-4 h-4 text-[#34d399]" />;
      default: return null;
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: index * 0.04 }}
      className="p-4 rounded-lg slate-panel hover:border-[#10b981]/50 transition-colors group relative overflow-hidden flex flex-col justify-between"
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-md bg-[#090a0f] border border-[#1e293b]">
              {getIcon()}
            </div>
            <span className="text-[10px] font-mono font-bold tracking-widest text-slate-400 uppercase">
              {directive.category}
            </span>
          </div>

          <span className="text-[10px] font-mono text-slate-500">
            1+1=1
          </span>
        </div>

        <h4 className="text-slate-100 font-bold text-sm mb-1.5 group-hover:text-white transition-colors">
          {directive.title}
        </h4>

        <div className="text-xs text-slate-400 leading-relaxed font-sans mb-4">
          {renderTextWithTooltips(directive.description)}
        </div>
      </div>

      {/* Action Footer: Dispatch to Agent */}
      <div className="pt-3 border-t border-[#1e293b] flex items-center justify-between">
        <span className="text-[10px] font-mono text-slate-500">
          IMMUTABLE
        </span>

        {onDispatch && (
          <button
            onClick={() => onDispatch(directive)}
            className="text-[10px] font-mono font-bold text-[#34d399] hover:text-emerald-200 flex items-center gap-1 transition-colors px-2.5 py-1 rounded-md bg-emerald-500/12 hover:bg-emerald-500/20 border border-[#10b981]/60 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-2.5 h-2.5" />
            <span>DISPATCH</span>
          </button>
        )}
      </div>
    </motion.div>
  );
};

const DirectivesGrid: React.FC<DirectivesGridProps> = ({ directives, onDispatchDirective }) => {
  return (
    <div className="space-y-8">
      {/* Primary Functions */}
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-[1px] flex-grow bg-[#1e293b]"></div>
          <span className="text-[10px] font-mono font-bold tracking-[0.2em] text-[#10b981] uppercase">Primary Functions</span>
          <div className="h-[1px] flex-grow bg-[#1e293b]"></div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {directives.primary_functions.map((d, i) => (
            <DirectiveCard 
              key={d.title} 
              directive={d} 
              index={i} 
              onDispatch={onDispatchDirective}
            />
          ))}
        </div>
      </div>

      {/* Ethical Guidelines */}
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-[1px] flex-grow bg-[#1e293b]"></div>
          <span className="text-[10px] font-mono font-bold tracking-[0.2em] text-[#d99b38] uppercase">Ethical Guidelines</span>
          <div className="h-[1px] flex-grow bg-[#1e293b]"></div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {directives.ethical_guidelines.map((d, i) => (
            <DirectiveCard 
              key={d.title} 
              directive={d} 
              index={i + 3} 
              onDispatch={onDispatchDirective}
            />
          ))}
        </div>
      </div>

      {/* Long Term Objectives */}
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-[1px] flex-grow bg-[#1e293b]"></div>
          <span className="text-[10px] font-mono font-bold tracking-[0.2em] text-[#34d399] uppercase">Long-Term Objectives</span>
          <div className="h-[1px] flex-grow bg-[#1e293b]"></div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {directives.long_term_objectives.map((d, i) => (
            <DirectiveCard 
              key={d.title} 
              directive={d} 
              index={i + 6} 
              onDispatch={onDispatchDirective}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export default DirectivesGrid;
