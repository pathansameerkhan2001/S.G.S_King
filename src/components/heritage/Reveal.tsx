"use client";

import { useRef, type CSSProperties, type ReactNode } from "react";

import { useScrollReveal } from "@/hooks/useScrollReveal";

type RevealProps = { children: ReactNode; delay?: number; as?: "div" | "li"; className?: string };

/** Gentle fade-up when scrolled into view (CSS only; skipped for reduced motion). */
export function Reveal({ children, delay = 0, as = "div", className }: RevealProps) {
  const liRef = useRef<HTMLLIElement>(null);
  const divRef = useRef<HTMLDivElement>(null);
  useScrollReveal(as === "li" ? liRef : divRef, 0.25);
  const props = {
    "data-reveal": "up",
    style: { "--reveal-delay": `${delay}s`, "--reveal-distance": "22px", "--reveal-duration": "0.7s" } as CSSProperties,
    className,
  };
  return as === "li" ? (
    <li ref={liRef} {...props}>
      {children}
    </li>
  ) : (
    <div ref={divRef} {...props}>
      {children}
    </div>
  );
}
