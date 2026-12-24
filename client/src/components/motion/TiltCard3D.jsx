import { useRef } from 'react';
import {
  motion,
  useMotionValue,
  useSpring,
  useMotionTemplate,
  useReducedMotion,
} from 'framer-motion';

/**
 * High-performance 3D perspective tilt card with specular cursor spotlight glare.
 * Uses Framer Motion values + springs directly on GPU compositor transforms
 * (zero React state updates per mousemove).
 */
export default function TiltCard3D({
  children,
  className = '',
  maxTilt = 8,
  scaleOnHover = 1.02,
  glare = true,
  glareColor = 'rgba(255, 255, 255, 0.28)',
  perspective = 950,
  onMouseEnter,
  onMouseLeave,
  ...rest
}) {
  const cardRef = useRef(null);
  const prefersReduced = useReducedMotion();

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const glareX = useMotionValue(50);
  const glareY = useMotionValue(50);
  const glareOpacity = useMotionValue(0);

  const springConfig = { stiffness: 260, damping: 22, mass: 0.55 };
  const rotateX = useSpring(rawRotateX, springConfig);
  const rotateY = useSpring(rawRotateY, springConfig);
  const smoothGlareOpacity = useSpring(glareOpacity, { stiffness: 220, damping: 24 });

  const glareBg = useMotionTemplate`radial-gradient(280px circle at ${glareX}% ${glareY}%, ${glareColor}, transparent 72%)`;

  const handlePointerMove = (e) => {
    if (prefersReduced || e.pointerType === 'touch') return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    rawRotateX.set((0.5 - py) * maxTilt * 2);
    rawRotateY.set((px - 0.5) * maxTilt * 2);
    glareX.set(px * 100);
    glareY.set(py * 100);
    glareOpacity.set(1);
  };

  const handlePointerLeave = (e) => {
    rawRotateX.set(0);
    rawRotateY.set(0);
    glareOpacity.set(0);
    onMouseLeave?.(e);
  };

  const handlePointerEnter = (e) => {
    if (!prefersReduced && e.pointerType !== 'touch') {
      glareOpacity.set(1);
    }
    onMouseEnter?.(e);
  };

  return (
    <motion.div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      whileHover={prefersReduced ? undefined : { scale: scaleOnHover }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      style={
        prefersReduced
          ? undefined
          : {
              transformPerspective: perspective,
              rotateX,
              rotateY,
              transformStyle: 'preserve-3d',
            }
      }
      className={`relative will-change-transform ${className}`}
      {...rest}
    >
      {children}
      {glare && !prefersReduced && (
        <motion.div
          aria-hidden="true"
          style={{ background: glareBg, opacity: smoothGlareOpacity }}
          className="pointer-events-none absolute inset-0 z-20 rounded-[inherit]"
        />
      )}
    </motion.div>
  );
}
