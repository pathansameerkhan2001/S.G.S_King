"use client";

import { useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from "react";

import type { ResolvedHeroSlide } from "@/lib/storefront/cms";

import { HeroPicture } from "./HeroPicture";

type HeroSliderProps = {
  slides: ResolvedHeroSlide[];
  autoplaySeconds?: number;
  transitionStyle?: "fade" | "slide";
};

export function HeroSlider({
  slides,
  autoplaySeconds = 5,
  transitionStyle = "fade",
}: HeroSliderProps) {
  const reduceMotion = useReducedMotion() ?? false;
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  // Only the first slide is rendered (and downloaded) during the initial page
  // load, so the hidden slides never compete with the LCP hero image. The rest
  // are mounted once the page has loaded, or as soon as the visitor changes slide.
  const [restMounted, setRestMounted] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const containerRef = useRef<HTMLElement>(null);

  const total = slides.length;
  const safeIndex = total > 0 ? active % total : 0;
  const multiSlide = total > 1;

  const goTo = useCallback(
    (index: number) => {
      if (total <= 1) return;
      setRestMounted(true);
      setActive((index + total) % total);
    },
    [total],
  );

  useEffect(() => {
    if (!multiSlide || restMounted) return;
    let idleId: number | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const mountRest = () => {
      if ("requestIdleCallback" in window) idleId = window.requestIdleCallback(() => setRestMounted(true), { timeout: 2000 });
      else timeoutId = setTimeout(() => setRestMounted(true), 200);
    };
    if (document.readyState === "complete") mountRest();
    else window.addEventListener("load", mountRest, { once: true });
    return () => {
      window.removeEventListener("load", mountRest);
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    };
  }, [multiSlide, restMounted]);

  const showSlide = (index: number) => index === 0 || index === safeIndex || restMounted;

  const next = useCallback(() => goTo(safeIndex + 1), [goTo, safeIndex]);
  const prev = useCallback(() => goTo(safeIndex - 1), [goTo, safeIndex]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVisibilityChange = () => setTabVisible(document.visibilityState === "visible");
    onVisibilityChange();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  useEffect(() => {
    // Autoplay starts once the other slides are mounted, so a rotation never fades to an unloaded image.
    if (!multiSlide || !restMounted || paused || reduceMotion || !tabVisible) return;
    const intervalMs = Math.min(15, Math.max(3, autoplaySeconds)) * 1000;
    const id = setTimeout(() => {
      setActive((i) => (i + 1) % total);
    }, intervalMs);
    return () => clearTimeout(id);
  }, [multiSlide, restMounted, paused, reduceMotion, tabVisible, autoplaySeconds, total, safeIndex]);

  if (total === 0) return null;

  const onTouchStart = (e: TouchEvent<HTMLElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    setPaused(true);
  };

  const onTouchEnd = (e: TouchEvent<HTMLElement>) => {
    const startX = touchStartX.current;
    touchStartX.current = null;
    setPaused(false);
    if (startX === null || !multiSlide) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX !== "number") return;
    const delta = startX - endX;
    if (Math.abs(delta) > 40) {
      if (delta > 0) next();
      else prev();
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (!multiSlide) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      prev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      next();
    }
  };

  const transitionClass = reduceMotion
    ? "duration-0"
    : transitionStyle === "slide"
      ? "transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
      : "transition-opacity duration-700 ease-out";

  return (
    <section
      ref={containerRef}
      aria-roledescription={multiSlide ? "carousel" : undefined}
      aria-label="Featured showcase"
      tabIndex={multiSlide ? 0 : undefined}
      onKeyDown={onKeyDown}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      className="relative w-full overflow-hidden border-b border-gold/35 bg-cream focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
    >
      <div className="relative aspect-[4/3] w-full sm:aspect-[16/9] lg:aspect-[16/9] lg:max-h-[680px]">
        {transitionStyle === "slide" ? (
          <div
            className={`flex h-full ${transitionClass}`}
            style={{ transform: `translateX(-${safeIndex * 100}%)` }}
          >
            {slides.map((slide, index) => (
              <div
                key={`${slide.id}-${index}`}
                aria-hidden={multiSlide ? index !== safeIndex : undefined}
                className="relative h-full w-full shrink-0"
              >
                {showSlide(index) && (
                  <HeroPicture desktopSrc={slide.desktopSrc} mobileSrc={slide.mobileSrc} alt={slide.alt} eager={index === 0} />
                )}
              </div>
            ))}
          </div>
        ) : (
          slides.map((slide, index) => {
            const isCurrent = index === safeIndex;
            return (
              <div
                key={`${slide.id}-${index}`}
                aria-hidden={multiSlide ? !isCurrent : undefined}
                className={`absolute inset-0 ${transitionClass} ${
                  isCurrent ? "z-10 opacity-100" : "pointer-events-none z-0 opacity-0"
                }`}
              >
                {showSlide(index) && (
                  <HeroPicture desktopSrc={slide.desktopSrc} mobileSrc={slide.mobileSrc} alt={slide.alt} eager={index === 0} />
                )}
              </div>
            );
          })
        )}

        {/* Subtle brand gold hairline accents (no text/overlays) */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px bg-gradient-to-r from-transparent via-gold/60 to-transparent"
        />

        {multiSlide && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label="Previous slide"
              className="absolute left-3 top-1/2 z-20 grid size-10 -translate-y-1/2 place-items-center rounded-full border border-gold/60 bg-ivory/90 text-burgundy shadow-soft backdrop-blur-sm transition-[background-color,color,border-color,transform] duration-200 hover:scale-105 hover:border-burgundy hover:bg-burgundy hover:text-ivory sm:left-6 sm:size-11"
            >
              <ChevronLeft aria-hidden="true" className="size-5" strokeWidth={1.9} />
            </button>

            <button
              type="button"
              onClick={next}
              aria-label="Next slide"
              className="absolute right-3 top-1/2 z-20 grid size-10 -translate-y-1/2 place-items-center rounded-full border border-gold/60 bg-ivory/90 text-burgundy shadow-soft backdrop-blur-sm transition-[background-color,color,border-color,transform] duration-200 hover:scale-105 hover:border-burgundy hover:bg-burgundy hover:text-ivory sm:right-6 sm:size-11"
            >
              <ChevronRight aria-hidden="true" className="size-5" strokeWidth={1.9} />
            </button>

            <div
              role="group"
              aria-label="Slide pagination"
              className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-gold/40 bg-ink/40 px-3 py-1.5 backdrop-blur-sm sm:bottom-5"
            >
              {slides.map((slide, index) => {
                const isCurrent = index === safeIndex;
                return (
                  <button
                    key={`${slide.id}-dot-${index}`}
                    type="button"
                    onClick={() => goTo(index)}
                    aria-label={`Slide ${index + 1} of ${total}`}
                    aria-current={isCurrent ? "true" : undefined}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      isCurrent ? "w-6 bg-gold" : "w-2 bg-ivory/75 hover:bg-ivory"
                    }`}
                  />
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
