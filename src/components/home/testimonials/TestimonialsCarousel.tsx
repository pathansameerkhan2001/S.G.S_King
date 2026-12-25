"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import type { Testimonial } from "@/content/testimonials";
import { copiesNeeded, loopTranslate, snapOffset } from "@/lib/storefront/carousel-loop";

import { TestimonialCard } from "./TestimonialCard";

/** Automatic speed, px per second. */
const SPEED = 38;

const control =
  "grid size-10 place-items-center rounded-full border border-gold/50 bg-ivory/90 text-burgundy shadow-soft transition-colors duration-300 hover:border-gold hover:bg-gold-pale";

/**
 * Reviews drifting slowly from left to right in an endless loop.
 *
 * The server renders each review once in a plain swipeable row, so it works without
 * JavaScript. Near the viewport, the set is repeated (hidden from assistive tech) and
 * the track is moved with a transform that wraps by exactly one set, so the seam is
 * invisible. Hover, keyboard focus, touch and the pause button stop the drift;
 * reduced-motion visitors only move it themselves.
 */
export function TestimonialsCarousel({ testimonials }: { testimonials: Testimonial[] }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLUListElement>(null);
  const [copies, setCopies] = useState(1);
  const [paused, setPaused] = useState(false);
  const loops = testimonials.length > 1;
  const active = copies > 1;

  // Per-frame state: kept out of React so moving never re-renders the cards.
  const motion = useRef({
    offset: 0,
    step: 0,
    goal: null as number | null,
    velocity: 0,
    hovered: false,
    focused: false,
    paused: false,
    drag: null as { id: number; x: number; time: number } | null,
  });

  useEffect(() => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track || !loops) return;

    const m = motion.current;
    const count = testimonials.length;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = 0;

    const measure = () => {
      const [a, b] = track.children;
      const step = b.getBoundingClientRect().left - a.getBoundingClientRect().left;
      if (step <= 0) return;
      // Keep the same card in place when the card width changes.
      if (m.step) {
        m.offset *= step / m.step;
        if (m.goal !== null) m.goal *= step / m.step;
      }
      m.step = step;
      setCopies(copiesNeeded(viewport.clientWidth, step * count));
    };

    const tick = (now: number) => {
      const dt = Math.min(now - last, 64) / 1000; // no leap after a background tab
      last = now;
      if (!m.drag) {
        if (m.goal !== null) {
          const left = m.goal - m.offset;
          if (reduced.matches || Math.abs(left) < 0.5) {
            m.offset = m.goal;
            m.goal = null;
          } else {
            m.offset += left * (1 - Math.exp(-7 * dt));
          }
        } else if (Math.abs(m.velocity) > SPEED) {
          // Glide after a swipe, then hand back to the drift.
          m.offset += m.velocity * dt;
          m.velocity *= Math.exp(-3.5 * dt);
        } else if (!m.paused && !m.hovered && !m.focused && !reduced.matches) {
          m.offset += SPEED * dt;
        }
      }
      if (track.children.length > count) {
        track.style.transform = `translate3d(${loopTranslate(m.offset, m.step * count)}px,0,0)`;
      }
      frame = requestAnimationFrame(tick);
    };

    const resize = new ResizeObserver(measure);
    // Runs only near the viewport; repeats are added (and images loaded) just before that.
    const visibility = new IntersectionObserver(
      (entries) => {
        cancelAnimationFrame(frame);
        // A fast jump down the page can queue "off" and "on" together: the latest one counts.
        if (!entries[entries.length - 1].isIntersecting) return;
        resize.observe(viewport);
        last = performance.now();
        frame = requestAnimationFrame(tick);
      },
      { rootMargin: "600px 0px" },
    );
    visibility.observe(viewport);

    return () => {
      cancelAnimationFrame(frame);
      visibility.disconnect();
      resize.disconnect();
    };
  }, [loops, testimonials.length]);

  // The no-JavaScript row can be scrolled natively; the loop starts from its beginning.
  useEffect(() => {
    if (active && viewportRef.current) viewportRef.current.scrollLeft = 0;
  }, [active]);

  const move = (direction: 1 | -1) => {
    const m = motion.current;
    if (!m.step) return;
    m.velocity = 0;
    m.goal = snapOffset(m.goal ?? m.offset, m.step, direction);
  };

  const togglePaused = () => {
    motion.current.paused = !paused;
    setPaused(!paused);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    move(event.key === "ArrowRight" ? 1 : -1);
  };

  // Touch/pen only: with a mouse, review text stays selectable.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const m = motion.current;
    if (!active || event.pointerType === "mouse" || m.drag) return;
    m.drag = { id: event.pointerId, x: event.clientX, time: event.timeStamp };
    m.goal = null;
    m.velocity = 0;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent) => {
    const m = motion.current;
    if (m.drag?.id !== event.pointerId) return;
    const dx = event.clientX - m.drag.x;
    const dt = Math.max(event.timeStamp - m.drag.time, 1) / 1000;
    m.offset += dx;
    m.velocity = Math.max(-2200, Math.min(2200, 0.6 * (dx / dt) + 0.4 * m.velocity));
    m.drag = { id: event.pointerId, x: event.clientX, time: event.timeStamp };
  };

  const onPointerEnd = (event: PointerEvent) => {
    const m = motion.current;
    if (m.drag?.id !== event.pointerId) return;
    // Held still before lifting, or the browser took over to scroll the page: no glide.
    if (event.type === "pointercancel" || event.timeStamp - m.drag.time > 90) m.velocity = 0;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) m.velocity = 0;
    m.drag = null;
  };

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Customer reviews"
      className="mx-auto mt-5 max-w-[1280px] sm:mt-7"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") motion.current.hovered = true;
      }}
      onPointerLeave={() => {
        motion.current.hovered = false;
      }}
      onFocus={(e) => {
        // Only keyboard focus: a clicked arrow must not keep the row stopped.
        motion.current.focused = e.target.matches(":focus-visible");
      }}
      onBlur={() => {
        motion.current.focused = false;
      }}
      onKeyDown={loops ? onKeyDown : undefined}
    >
      <div
        ref={viewportRef}
        tabIndex={loops ? 0 : undefined}
        role={loops ? "group" : undefined}
        aria-label={loops ? "Reviews, use the left and right arrow keys to move" : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        className={[
          "rounded-2xl pb-10 pt-4",
          active
            ? "touch-pan-y touch-pinch-zoom overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_2.5%,#000_97.5%,transparent)]"
            : "overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        ].join(" ")}
      >
        <ul
          ref={trackRef}
          aria-label="Customer reviews"
          className={`flex justify-center-safe gap-4 sm:gap-6 lg:gap-5 xl:gap-7 ${active ? "will-change-transform" : ""}`}
        >
          {Array.from({ length: copies }, (_, copy) =>
            testimonials.map((testimonial) => (
              <li
                key={`${copy}-${testimonial.id}`}
                aria-hidden={copy > 0 || undefined}
                className="w-[80%] max-w-[320px] shrink-0 sm:w-[calc((100%-1.5rem)/2)] sm:max-w-none lg:w-[calc((100%-3*1.25rem)/4)] xl:w-[calc((100%-3*1.75rem)/4)]"
              >
                <TestimonialCard testimonial={testimonial} eager={active} />
              </li>
            )),
          )}
        </ul>
      </div>

      {loops && (
        <div className="flex items-center justify-center gap-3">
          <button type="button" onClick={() => move(-1)} aria-label="Previous review" className={control}>
            <ChevronLeft aria-hidden="true" className="size-5" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={togglePaused}
            aria-label={paused ? "Play moving reviews" : "Pause moving reviews"}
            className={`${control} motion-reduce:hidden`}
          >
            {paused ? (
              <Play aria-hidden="true" className="size-4" strokeWidth={1.8} />
            ) : (
              <Pause aria-hidden="true" className="size-4" strokeWidth={1.8} />
            )}
          </button>
          <button type="button" onClick={() => move(1)} aria-label="Next review" className={control}>
            <ChevronRight aria-hidden="true" className="size-5" strokeWidth={1.8} />
          </button>
        </div>
      )}
    </div>
  );
}
