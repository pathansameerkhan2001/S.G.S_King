"use client";

import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";

import { createGalleryController, STEP_MS, type CarouselPath, type GalleryController } from "@/lib/gallery-carousel";

const DRAG_THRESHOLD = 8;
/** How far a flick carries on, in ms of its current speed, and at most this many cards. */
const FLICK_MS = 180;
const FLICK_MAX = 2;

type Options = {
  /** Number of cards in the list element (its direct children). */
  count: number;
  path?: CarouselPath;
  stepMs?: number;
  /** Keep `active` up to date, for pagination dots. */
  trackActive?: boolean;
};

/**
 * Behaviour shared by the moving carousels: seamless automatic movement (paused
 * on hover, keyboard focus, touch and while off screen), arrows, arrow keys and
 * drag / swipe. Visitors who prefer reduced motion get no automatic movement.
 */
export function useMovingCarousel({ count, path = "showcase", stepMs = STEP_MS, trackActive = false }: Options) {
  const reduceMotion = useReducedMotion() ?? false;
  const frameRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const controllerRef = useRef<GalleryController | null>(null);
  const dragRef = useRef<{ id: number; x: number; time: number; from: number; to: number; speed: number; pitch: number; moved: boolean } | null>(null);
  const draggedRef = useRef(false);
  const [active, setActive] = useState(0);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const frame = frameRef.current;
    const list = listRef.current;
    if (!frame || !list || count === 0) return;
    const controller = createGalleryController(Array.from(list.children) as HTMLElement[], reduceMotion, path, stepMs);
    controllerRef.current = controller;

    let timer = 0;
    const near = new IntersectionObserver(
      (entries) => {
        // A fast jump can queue "off" and "on" together: the latest one counts.
        const entry = entries[entries.length - 1];
        controller.hold("offscreen", !entry.isIntersecting);
        window.clearInterval(timer);
        if (!entry.isIntersecting) return;
        setSeen(true);
        // Dots only need an occasional look at the position, and only while visible.
        if (trackActive) timer = window.setInterval(() => setActive(controller.current()), 300);
      },
      { rootMargin: "150px 0px" },
    );
    near.observe(frame);

    return () => {
      window.clearInterval(timer);
      near.disconnect();
      controller.destroy();
      controllerRef.current = null;
    };
  }, [count, path, stepMs, trackActive, reduceMotion]);

  const step = (direction: -1 | 1) => {
    controllerRef.current?.step(direction);
    if (trackActive) setActive(controllerRef.current?.current() ?? 0);
  };
  const goTo = (index: number) => {
    controllerRef.current?.goTo(index);
    if (trackActive) setActive(index);
  };

  const endDrag = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.moved) {
      controllerRef.current?.hold("drag", false); // a plain click or tap
      return;
    }
    const recent = event.timeStamp - drag.time < 80;
    const flick = recent ? Math.max(-FLICK_MAX, Math.min(FLICK_MAX, drag.speed * FLICK_MS)) : 0;
    controllerRef.current?.dragEnd(Math.round(drag.to + flick));
  };

  return {
    frameRef,
    listRef,
    /** Index of the centre card (only with `trackActive`). */
    active,
    /** True once the carousel has been on, or close to, the screen. */
    seen,
    step,
    goTo,
    /** For the element that contains the cards and the controls. */
    regionProps: {
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        step(event.key === "ArrowLeft" ? -1 : 1);
      },
      onPointerEnter: (event: PointerEvent) => {
        if (event.pointerType === "mouse") controllerRef.current?.hold("hover", true);
      },
      onPointerLeave: (event: PointerEvent) => {
        if (event.pointerType === "mouse") controllerRef.current?.hold("hover", false);
      },
      // Keyboard users get the same pause while they are inside.
      onFocus: (event: FocusEvent) => controllerRef.current?.hold("focus", event.target.matches(":focus-visible")),
      onBlur: () => controllerRef.current?.hold("focus", false),
    },
    /** For the frame around the cards. */
    dragProps: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        const controller = controllerRef.current;
        const card = listRef.current?.firstElementChild as HTMLElement | null | undefined;
        draggedRef.current = false;
        if (!controller || !card || dragRef.current || !event.isPrimary || event.button !== 0) return;
        const pitch = card.offsetWidth;
        const from = controller.dragStart();
        dragRef.current = { id: event.pointerId, x: event.clientX, time: event.timeStamp, from, to: from, speed: 0, pitch, moved: false };
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        const drag = dragRef.current;
        if (!drag || drag.id !== event.pointerId) return;
        const dx = event.clientX - drag.x;
        if (!drag.moved) {
          if (Math.abs(dx) < DRAG_THRESHOLD) return;
          drag.moved = true;
          draggedRef.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        }
        const to = drag.from - dx / drag.pitch;
        const elapsed = event.timeStamp - drag.time;
        if (elapsed > 0) drag.speed = (to - drag.to) / elapsed;
        drag.to = to;
        drag.time = event.timeStamp;
        controllerRef.current?.dragTo(to);
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      // Letting go after a drag must not open the card under the pointer.
      onClickCapture: (event: MouseEvent) => {
        if (!draggedRef.current) return;
        draggedRef.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
    },
  };
}
