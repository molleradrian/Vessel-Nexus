import React from 'react';
import { motion } from 'motion/react';
import { ProjectDetails } from '../types';

interface ProjectStatusProps {
  name: string;
  data: ProjectDetails;
  onClick: () => void;
}

const ProjectStatus: React.FC<ProjectStatusProps> = ({ name, data, onClick }) => {
  const isPriority = name === 'aether_extension';
  const displayName = name.replace(/_/g, ' ');

  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-label={`Inspect ${displayName} project details (${data.status})`}
      whileHover={{ translateY: -1 }}
      whileTap={{ scale: 0.99 }}
      className={`
      w-full text-left relative overflow-hidden flex flex-col p-4 rounded-lg border cursor-pointer transition-colors duration-200 group
      ${isPriority 
        ? 'bg-emerald-500/8 border-[#10b981]/60 hover:border-[#10b981]' 
        : 'slate-panel hover:border-slate-600'}
    `}>
      <div className="flex justify-between items-start mb-3 w-full">
        <h4 className="text-sm font-bold uppercase tracking-wider text-slate-200 group-hover:text-white transition-colors">
          {displayName}
        </h4>
        {isPriority && (
          <span className="text-[10px] text-[#d99b38] font-mono font-bold tracking-wider">
            PRIORITY
          </span>
        )}
      </div>
      
      <div className="space-y-2 pointer-events-none w-full">
        <div className="flex justify-between text-xs items-center gap-2">
          <span className="text-slate-500 font-mono text-[10px]">FORMAT</span>
          <span className="text-slate-300 font-medium truncate max-w-[160px]">{data.format}</span>
        </div>
        <div className="flex justify-between text-xs items-center gap-2">
          <span className="text-slate-500 font-mono text-[10px]">STATUS</span>
          <span className={`text-[11px] font-mono truncate max-w-[190px] ${
            isPriority ? 'text-[#34d399]' : 'text-slate-400'
          }`}>
            {data.status}
          </span>
        </div>
      </div>
      
      {/* Interaction Indicator */}
      <div className="mt-3 pt-2 border-t border-[#1e293b] flex items-center justify-between w-full text-[10px] font-mono text-slate-500 group-hover:text-[#34d399] transition-colors">
        <span>INSPECT PROJECT</span>
        <span aria-hidden="true">→</span>
      </div>
    </motion.button>
  );
};

export default ProjectStatus;