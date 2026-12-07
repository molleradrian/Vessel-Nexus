import React, { useEffect, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';

const AetheriumBackground: React.FC = () => {
  const [mounted, setMounted] = useState(false);

  // Initialize mouse values at center of viewport
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  // Springs for smooth fluid trailing
  const springPrimary = { damping: 35, stiffness: 100, mass: 0.6 };
  const springFluid = { damping: 55, stiffness: 60, mass: 1.2 };
  const springGrid = { damping: 80, stiffness: 30 };

  const xPrimary = useSpring(mouseX, springPrimary);
  const yPrimary = useSpring(mouseY, springPrimary);

  const xFluid = useSpring(mouseX, springFluid);
  const yFluid = useSpring(mouseY, springFluid);

  const xGrid = useSpring(mouseX, springGrid);
  const yGrid = useSpring(mouseY, springGrid);

  // Warp effects for grid skew and subtle parallax translations
  const gridSkewX = useTransform(xGrid, [0, 1920], [-4, 4]);
  const gridSkewY = useTransform(yGrid, [0, 1080], [-3, 3]);
  const parallaxX = useTransform(xGrid, [0, 1920], [-15, 15]);
  const parallaxY = useTransform(yGrid, [0, 1080], [-10, 10]);

  // Transform values for organic geo-orbs and grid offset
  const orbTransformX = useTransform(xGrid, [0, 1920], [10, -10]);
  const orbTransformY = useTransform(yGrid, [0, 1080], [15, -15]);
  const bgTransformX = useTransform(xGrid, [0, 1920], [-10, 10]);
  const bgTransformY = useTransform(yGrid, [0, 1080], [-8, 8]);

  useEffect(() => {
    setMounted(true);
    // Set initial position to browser center
    mouseX.set(window.innerWidth / 2);
    mouseY.set(window.innerHeight / 2);

    const handleMouseMove = (e: MouseEvent) => {
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, [mouseX, mouseY]);

  if (!mounted) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none">
      
      {/* Subtle Ambient Telemetry Glow */}
      <div className="absolute inset-0 mix-blend-screen opacity-30">
        <motion.div
          className="absolute rounded-full w-[45vw] h-[45vw] bg-[#10b981]/[0.04] blur-[140px] -translate-x-1/2 -translate-y-1/2"
          style={{
            left: xPrimary,
            top: yPrimary,
          }}
        />
        <motion.div
          className="absolute rounded-full w-[35vw] h-[35vw] bg-[#d99b38]/[0.025] blur-[120px] -translate-x-1/2 -translate-y-1/2"
          style={{
            left: xFluid,
            top: yFluid,
          }}
        />
      </div>

      {/* Subtle Orbital Telemetry Rings */}
      <div className="absolute inset-0 opacity-20">
        <motion.div
          className="absolute left-1/4 top-1/4 w-32 h-32 rounded-full border border-[#1e293b]"
          style={{
            x: parallaxX,
            y: parallaxY,
          }}
          animate={{
            rotate: 360,
            scale: [1, 1.04, 1],
          }}
          transition={{
            duration: 28,
            repeat: Infinity,
            ease: "linear"
          }}
        />

        <motion.div
          className="absolute right-1/4 top-1/3 w-48 h-48 rounded-full border border-[#1e293b]/70 flex items-center justify-center"
          style={{
            x: orbTransformX,
            y: orbTransformY,
          }}
          animate={{
            rotate: -360,
          }}
          transition={{
            duration: 45,
            repeat: Infinity,
            ease: "linear"
          }}
        >
          <div className="w-40 h-40 rounded-full border border-dashed border-[#10b981]/10" />
        </motion.div>
      </div>

      {/* Warping Telemetry Grid Overlay */}
      <motion.div 
        className="absolute inset-0 opacity-[0.06]"
        style={{
          skewX: gridSkewX,
          skewY: gridSkewY,
          x: bgTransformX,
          y: bgTransformY,
        }}
      >
        <div className="w-full h-full" style={{
          backgroundImage: `
            radial-gradient(circle, rgba(16,185,129,0.22) 1px, transparent 1px),
            linear-gradient(to right, rgba(30,41,59,0.5) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(30,41,59,0.5) 1px, transparent 1px)
          `,
          backgroundSize: '48px 48px',
        }} />
      </motion.div>

      {/* Subtle horizontal scan trace */}
      <div className="absolute inset-x-0 top-0 h-full overflow-hidden opacity-[0.03]">
        <motion.div
          className="w-full h-[1px] bg-gradient-to-r from-transparent via-[#10b981] to-transparent"
          animate={{
            y: ['0vh', '100vh']
          }}
          transition={{
            duration: 14,
            repeat: Infinity,
            ease: "linear"
          }}
        />
      </div>

    </div>
  );
};

export default AetheriumBackground;
