import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CANON_DATA } from '../constants';
import { Info, Zap, Split, Circle, Play, Pause, RefreshCw } from 'lucide-react';
import { TermTooltip } from './TermTooltip';

const AxiomVisual: React.FC<{ axiomId: string }> = ({ axiomId }) => {
  return (
    <div className="relative w-full h-48 md:h-64 flex items-center justify-center overflow-hidden bg-[#090a0f] rounded-lg border border-[#1e293b]">
      {/* Background Grid Accent */}
      <div className="absolute inset-0 opacity-20" 
           style={{ 
             backgroundImage: 'radial-gradient(circle, #1e293b 1px, transparent 1px)', 
             backgroundSize: '24px 24px' 
           }} 
      />

      <AnimatePresence mode="wait">
        {axiomId === '0' && (
          <motion.div
            key="0"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.2 }}
            transition={{ duration: 0.5 }}
            className="relative flex items-center justify-center"
          >
            <div className="w-32 h-32 rounded-full border-2 border-[#1e293b] border-dashed animate-[spin_20s_linear_infinite]" />
            <div className="absolute w-16 h-16 rounded-full bg-[#0d131a] border border-[#1e293b] flex items-center justify-center">
              <span className="text-slate-400 font-mono text-xl">Ψ₀</span>
            </div>
            <motion.div 
               animate={{ opacity: [0.1, 0.25, 0.1] }}
               transition={{ duration: 4, repeat: Infinity }}
               className="absolute w-40 h-40 bg-[#10b981]/5 rounded-full blur-xl" 
            />
          </motion.div>
        )}

        {axiomId === '0.1' && (
          <motion.div
            key="0.1"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.2 }}
            transition={{ duration: 0.5 }}
            className="relative flex items-center justify-center"
          >
            <div className="w-32 h-32 rounded-full border-2 border-[#1e293b] animate-[spin_15s_linear_infinite]" />
            <motion.div 
              animate={{ 
                x: [-2, 2, -1, 1, 0],
                y: [1, -1, 2, -2, 0],
                opacity: [0.6, 1, 0.85]
              }}
              transition={{ duration: 0.2, repeat: Infinity, repeatType: "reverse" }}
              className="absolute w-4 h-4 bg-[#10b981] rounded-full shadow-[0_0_15px_rgba(16,185,129,0.8)]"
            />
            <div className="absolute -bottom-8 text-[#34d399]/70 font-mono text-[10px] tracking-widest">FLUCTUATION_DETECTED</div>
          </motion.div>
        )}

        {axiomId === '1' && (
          <motion.div
            key="1"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.2 }}
            transition={{ duration: 0.5 }}
            className="relative flex items-center justify-center w-full"
          >
            <div className="flex gap-12 items-center">
              <motion.div 
                initial={{ x: 20 }}
                animate={{ x: 0 }}
                className="w-16 h-16 rounded-full border border-[#10b981]/60 bg-emerald-500/12 flex items-center justify-center"
              >
                <span className="text-[#34d399] font-mono text-sm font-bold">+</span>
              </motion.div>
              
              <div className="h-px w-16 bg-gradient-to-r from-[#10b981] to-[#f87171] relative">
                <motion.div 
                  animate={{ left: ["0%", "100%", "0%"] }}
                  transition={{ duration: 2, repeat: Infinity }}
                  className="absolute top-1/2 -translate-y-1/2 w-1.5 h-1.5 bg-white rounded-full shadow-[0_0_8px_white]"
                />
              </div>

              <motion.div 
                initial={{ x: -20 }}
                animate={{ x: 0 }}
                className="w-16 h-16 rounded-full border border-[#991b1b] bg-red-500/12 flex items-center justify-center"
              >
                <span className="text-[#f87171] font-mono text-sm font-bold">-</span>
              </motion.div>
            </div>
            
            <div className="absolute -top-12 flex flex-col items-center">
               <span className="text-slate-100 font-mono text-xs font-bold mb-1">∆ = 1</span>
               <div className="h-4 w-px bg-[#10b981]" />
            </div>
            
            <div className="absolute -bottom-10 text-slate-400 font-mono text-[10px] tracking-widest uppercase">Symmetry Broken · Ψ₁</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const PhilosophyVisualizer: React.FC = () => {
  const [activeAxiom, setActiveAxiom] = useState<string>('0.1');
  const [isAutoCycling, setIsAutoCycling] = useState<boolean>(false);
  const axioms = CANON_DATA.philosophy.axioms;

  const axiomData = [
    { id: '0', icon: Circle, label: 'The Ground', title: 'Axiom 0' },
    { id: '0.1', icon: Zap, label: 'Fluctuation', title: 'Axiom 0.1' },
    { id: '1', icon: Split, label: 'Separation', title: 'Axiom 1' },
  ];

  useEffect(() => {
    if (!isAutoCycling) return;

    const interval = setInterval(() => {
      setActiveAxiom(prev => {
        const currIndex = axiomData.findIndex(a => a.id === prev);
        const nextIndex = (currIndex + 1) % axiomData.length;
        return axiomData[nextIndex].id;
      });
    }, 5000);

    return () => clearInterval(interval);
  }, [isAutoCycling, axiomData]);

  return (
    <div id="philosophy-visualizer" className="nexus-dashboard rounded-xl overflow-hidden flex flex-col md:flex-row h-full">
      {/* Navigation Sidebar (.axiom-sidebar) */}
      <div className="w-full md:w-56 border-b md:border-b-0 md:border-r border-[#1e293b] bg-[#0d131a]/70 p-4 space-y-2 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-4 px-1">
            <h3 className="text-[10px] font-mono text-slate-400 uppercase tracking-widest">Axiom Selector</h3>
            <button
              type="button"
              onClick={() => setIsAutoCycling(!isAutoCycling)}
              aria-pressed={isAutoCycling}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono transition-all border cursor-pointer whitespace-nowrap ${
                isAutoCycling 
                  ? 'axiom-item-active' 
                  : 'bg-[#090a0f] text-slate-400 border-[#1e293b] hover:text-slate-200'
              }`}
              title="Toggle Auto Cycle Operations for Axioms"
            >
              {isAutoCycling ? (
                <>
                  <Pause className="w-2.5 h-2.5 text-[#10b981]" aria-hidden="true" />
                  <span>CYCLE ON</span>
                </>
              ) : (
                <>
                  <Play className="w-2.5 h-2.5 text-[#d99b38]" aria-hidden="true" />
                  <span>AUTO CYCLE</span>
                </>
              )}
            </button>
          </div>

          {axiomData.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={activeAxiom === item.id}
              onClick={() => {
                setActiveAxiom(item.id);
                setIsAutoCycling(false);
              }}
              className={`
                w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all group my-1 cursor-pointer
                ${activeAxiom === item.id 
                  ? 'axiom-item-active' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-[#090a0f]/70 border border-transparent'}
              `}
            >
              <item.icon className={`w-4 h-4 ${activeAxiom === item.id ? 'text-[#10b981]' : 'text-slate-500 group-hover:text-slate-300'}`} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div className="pt-4 border-t border-[#1e293b] hidden md:block space-y-3">
           {isAutoCycling && (
             <div className="flex items-center gap-2 px-2 text-[10px] font-mono text-[#34d399] bg-emerald-500/10 border border-[#10b981]/40 rounded p-1.5">
                <RefreshCw className="w-3 h-3 animate-spin text-[#10b981]" />
                <span className="tracking-tight">AXIOMS CYCLING (5s)</span>
             </div>
           )}

           <div>
             <div className="flex items-center gap-2 text-slate-500 mb-1.5 px-1">
                <Info className="w-3 h-3" />
                <span className="text-[10px] font-mono uppercase tracking-tight">Equation</span>
             </div>
             <div className="bg-[#090a0f] rounded-lg p-2.5 text-center border border-[#1e293b]">
                <TermTooltip termKey="coalescence">
                  <span className="text-[#34d399] font-mono text-xs font-bold">{CANON_DATA.philosophy.equation}</span>
                </TermTooltip>
             </div>
           </div>
        </div>
      </div>

      {/* Main Content Area (.axiom-detail) */}
      <div className="flex-1 p-6 flex flex-col">
        <div className="mb-6">
          <div className="flex items-center justify-between mb-1.5">
             <span className="text-xs font-mono text-[#10b981] uppercase tracking-wider font-semibold">
               Core Philosophy · {axiomData.find(a => a.id === activeAxiom)?.title}
             </span>
             <span className="text-[10px] font-mono text-[#d99b38]">CANON VERIFIED</span>
          </div>
          <h2 className="text-xl font-bold text-slate-50 mb-3 tracking-tight">
             {activeAxiom === '0' && 'The Ground of Difference'}
             {activeAxiom === '0.1' && 'Spontaneous Asymmetry'}
             {activeAxiom === '1' && 'Irreversible Separation'}
          </h2>
          
          <div className="min-h-[80px]">
            <p className="text-slate-300 text-sm leading-relaxed">
              "{axioms[activeAxiom as keyof typeof axioms]}"
            </p>
          </div>
        </div>

        <AxiomVisual axiomId={activeAxiom} />
        
        <div className="mt-6 pt-4 border-t border-[#1e293b] flex justify-between items-center">
           <span className="text-[10px] font-mono text-slate-500">SOURCE: VESSEL_NEXUS_CANON</span>
           <div className="flex gap-1.5">
              {[0, 1, 2].map(i => (
                <div key={i} className={`w-1.5 h-1.5 rounded-full ${i === axiomData.findIndex(a => a.id === activeAxiom) ? 'bg-[#10b981]' : 'bg-[#1e293b]'}`} />
              ))}
           </div>
        </div>
      </div>
    </div>
  );
};

export default PhilosophyVisualizer;
