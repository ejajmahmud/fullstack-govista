import * as React from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";

type RevealProps = Omit<HTMLMotionProps<"div">, "children"> & {
  /** Stagger index — delays the reveal by index * step. */
  index?: number;
  /** Per-index delay step in seconds. */
  step?: number;
  /** Animate when scrolled into view instead of on mount. */
  inView?: boolean;
  children?: React.ReactNode;
};

const EASE = [0.23, 1, 0.32, 1] as const;

/**
 * Reveal — fade + rise entrance with optional stagger. Honors reduced-motion
 * (renders static). Use for hero blocks, lists, and section reveals.
 */
export function Reveal({
  index = 0,
  step = 0.06,
  inView = false,
  children,
  ...props
}: RevealProps) {
  const reduce = useReducedMotion();
  if (reduce) return <motion.div {...props}>{children}</motion.div>;

  const transition = { duration: 0.5, ease: EASE, delay: index * step };
  const anim = inView
    ? { whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-80px" } }
    : { animate: { opacity: 1, y: 0 } };

  return (
    <motion.div initial={{ opacity: 0, y: 14 }} transition={transition} {...anim} {...props}>
      {children}
    </motion.div>
  );
}
