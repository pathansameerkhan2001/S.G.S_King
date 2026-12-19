"use client";

import { useRef } from "react";

import { LeafSprig } from "@/components/decor/Ornaments";
import { useScrollReveal } from "@/hooks/useScrollReveal";

/** Gold rule + leaf ornament whose lines extend outward when scrolled into view. */
export function RevealDivider({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useScrollReveal(ref, 0.8);
  return (
    <div ref={ref} aria-hidden="true" data-reveal="line" className={`flex items-center justify-center gap-2.5 ${className}`}>
      <span className="reveal-line h-px w-16 origin-right bg-gradient-to-r from-gold/0 to-gold sm:w-24" />
      <LeafSprig className="h-4 w-7 text-gold-deep" />
      <span className="reveal-line h-px w-16 origin-left bg-gradient-to-l from-gold/0 to-gold sm:w-24" />
    </div>
  );
}
