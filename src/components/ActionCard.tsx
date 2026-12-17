import React from 'react';
import { Check } from 'lucide-react';
import { ActionItem } from '../types';
import { TermTooltip } from './TermTooltip';

interface ActionCardProps {
  action: ActionItem;
  isCompleted?: boolean;
  onToggleComplete?: (action: ActionItem) => void;
}

const renderWithTooltips = (text: string) => {
  const termsMap: Array<{ key: string; label: string }> = [
    { key: "phonon field", label: "Phonon Tax" },
    { key: "cosmic ripple tracker", label: "CRT" },
    { key: "sovereign node", label: "Sovereign Mirror" },
    { key: "first separation", label: "Axiom 1" },
    { key: "delta triode", label: "Delta Triode" },
    { key: "nephilim drop", label: "Nephilim Drop" },
    { key: "utopia planitia", label: "Utopia Planitia" }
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

const ActionCard: React.FC<ActionCardProps> = ({
  action,
  isCompleted = false,
  onToggleComplete
}) => {
  const getTextColor = (leverage: string) => {
    switch (leverage) {
      case 'Critical': return 'text-[#34d399]';
      case 'High': return 'text-[#d99b38]';
      case 'Essential': return 'text-sky-400';
      default: return 'text-slate-400';
    }
  };

  return (
    <div
      className={`relative group overflow-hidden slate-panel p-6 rounded-xl transition-all duration-200 flex flex-col ${
        isCompleted
          ? 'border-[#10b981]/50 bg-[#0d131a]/90'
          : 'hover:border-[#10b981]/60'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-mono mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`font-bold uppercase tracking-wider ${getTextColor(action.leverage)}`}>
            {action.leverage} Leverage
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-slate-500">{action.id}</span>
          {isCompleted && (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-[#34d399] font-semibold">Accomplished</span>
            </>
          )}
        </div>

        {onToggleComplete && (
          <button
            type="button"
            role="checkbox"
            aria-checked={isCompleted}
            aria-label={`Mark ${action.title} as ${isCompleted ? 'pending' : 'accomplished'}`}
            onClick={() => onToggleComplete(action)}
            className="w-8 h-8 -mr-1.5 flex items-center justify-center rounded-lg hover:bg-slate-800/50 transition-colors shrink-0 cursor-pointer"
          >
            <span
              className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                isCompleted
                  ? 'bg-[#10b981] border-[#10b981] text-[#090a0f]'
                  : 'bg-[#090a0f] border-slate-600 group-hover:border-[#10b981]'
              }`}
            >
              {isCompleted && <Check className="w-3 h-3 stroke-[3]" />}
            </span>
          </button>
        )}
      </div>

      <h3
        className={`text-lg font-bold mb-3 tracking-tight transition-colors ${
          isCompleted ? 'line-through text-slate-400' : 'text-slate-100'
        }`}
      >
        {action.title}
      </h3>
      
      <div className={`text-sm leading-relaxed mb-6 ${isCompleted ? 'text-slate-500' : 'text-slate-400'}`}>
        {renderWithTooltips(action.description)}
      </div>

      <div className="mt-auto border-t border-[#1e293b] pt-4">
        <div className="text-xs text-slate-400 font-mono">
          <span className="text-slate-500">CONTEXT · </span>
          {renderWithTooltips(action.context)}
        </div>
      </div>
    </div>
  );
};

export default ActionCard;
