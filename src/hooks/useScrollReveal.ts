"use client";

import { useEffect, type RefObject } from "react";

/**
 * Scroll-triggered entrance for `[data-reveal]` elements (the container itself
 * and/or its descendants), styled in globals.css.
 *
 * Nothing is hidden in the server HTML, so content (and product images) is
 * visible as soon as it arrives, without waiting for JavaScript. After
 * hydration, only elements that are still below the viewport are hidden, and
 * each one animates in once, when `amount` of it has scrolled into view.
 * Skipped entirely for visitors who prefer reduced motion.
 */
export function useScrollReveal(ref: RefObject<HTMLElement | null>, amount = 0.2) {
  useEffect(() => {
    const root = ref.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const candidates = root.hasAttribute("data-reveal") ? [root] : [];
    candidates.push(...root.querySelectorAll<HTMLElement>("[data-reveal]"));
    const below = candidates.filter((el) => el.getBoundingClientRect().top > window.innerHeight);
    if (below.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.revealState = "shown";
          observer.unobserve(entry.target);
        }
      },
      { threshold: amount },
    );
    for (const el of below) {
      el.dataset.revealState = "hidden";
      observer.observe(el);
    }
    return () => {
      observer.disconnect();
      // Never leave content hidden if the component unmounts mid-way.
      for (const el of below) if (el.dataset.revealState === "hidden") el.dataset.revealState = "shown";
    };
  }, [ref, amount]);
}
