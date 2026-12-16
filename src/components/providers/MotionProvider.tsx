"use client";

import { LazyMotion, MotionConfig } from "framer-motion";
import type { ReactNode } from "react";

// Animation features load in a separate chunk after hydration, keeping them out of
// the initial JavaScript; components use the lightweight `m` element.
const loadFeatures = () => import("./motion-features").then((mod) => mod.default);

/** Makes every Framer Motion animation respect `prefers-reduced-motion`. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
