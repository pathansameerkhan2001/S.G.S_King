/**
 * Motion engine for the wholesale product gallery.
 *
 * Every card runs the same infinite transform animation, offset by its place in
 * the line. A card leaves on the left and re-enters on the right while it is far
 * outside the frame, so the loop has no seam and needs no duplicated cards. The
 * browser's compositor does the movement: no JavaScript runs per frame except
 * during a drag or an arrow/dot transition.
 *
 * "Position" is the (fractional) index of the card in the centre.
 */

/** Time for the line to advance by one card. */
export const STEP_MS = 3200;
const GLIDE_MS = 650;

/** Card size relative to the centre card, and spacing between cards. */
const EDGE_SCALE = 0.68;
const FALLOFF = 1.6;
const GAP = 0.08;

export const mod = (n: number, m: number) => ((n % m) + m) % m;

/** Scale of a card `d` places from the centre: 1 in the middle, easing down outwards. */
export function cardScale(d: number) {
  return EDGE_SCALE + (1 - EDGE_SCALE) / (1 + (d / FALLOFF) ** 2);
}

/** Centre offset in card widths. The integral of cardScale plus a gap, so spacing follows size. */
export function cardOffset(d: number) {
  return (EDGE_SCALE + GAP) * d + (1 - EDGE_SCALE) * FALLOFF * Math.atan(d / FALLOFF);
}

/** `--w` is the centre card's width, set in CSS per breakpoint. */
export function cardTransform(d: number) {
  return `translate3d(calc(var(--w) * ${cardOffset(d).toFixed(4)}), 0, 0) scale(${cardScale(d).toFixed(4)})`;
}

/** Signed distance of card `index` from the centre, in [-count/2, count/2). */
export function cardDistance(index: number, position: number, count: number) {
  return mod(index - position + count / 2, count) - count / 2;
}

/** One full trip from the far right to the far left. */
export function cardKeyframes(count: number): Keyframe[] {
  const samples = count * 4;
  return Array.from({ length: samples + 1 }, (_, i) => ({
    transform: cardTransform(count / 2 - (i / samples) * count),
  }));
}

export type GalleryController = ReturnType<typeof createGalleryController>;

export function createGalleryController(cards: HTMLElement[], reducedMotion: boolean) {
  const count = cards.length;
  const keyframes = cardKeyframes(count);
  const animations = cards.map((card) => {
    const animation = card.animate(keyframes, { duration: count * STEP_MS, iterations: Infinity });
    animation.pause();
    return animation;
  });
  const holds = new Set<string>(["offscreen"]);
  let frame = 0;
  let target: number | null = null;

  const seek = (position: number) => {
    animations.forEach((animation, i) => {
      animation.currentTime = mod(count / 2 - i + position, count) * STEP_MS;
    });
  };
  const position = () => mod(Number(animations[0].currentTime ?? 0) / STEP_MS - count / 2, count);

  const sync = () => {
    if (!reducedMotion && holds.size === 0 && target === null) {
      animations.forEach((animation) => animation.play());
    } else if (animations[0].playState === "running") {
      const at = position();
      animations.forEach((animation) => animation.pause());
      seek(at); // keeps every card on exactly the same clock
    }
  };

  const stopGlide = () => {
    cancelAnimationFrame(frame);
    target = null;
  };

  /** Eases to a position; values outside 0…count simply wrap around. */
  const glideTo = (to: number) => {
    const from = position();
    stopGlide();
    target = to;
    sync();
    if (reducedMotion) {
      seek(to);
      target = null;
      return;
    }
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      const t = Math.min(1, (now - start) / GLIDE_MS);
      seek(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        target = null;
        sync();
      }
    };
    frame = requestAnimationFrame(tick);
  };

  /** Shortest way round to `to`, measured from `from`. */
  const nearest = (to: number, from: number) => from + cardDistance(to, from, count);

  seek(0);

  return {
    position,
    /** Where the gallery is heading (during a glide) or currently is. */
    current: () => mod(Math.round(target ?? position()), count),
    /** Movement stops while any reason is held. */
    hold(reason: string, held: boolean) {
      if (held) holds.add(reason);
      else holds.delete(reason);
      sync();
    },
    step(direction: -1 | 1) {
      const from = position();
      // Quick repeated clicks build on the pending destination.
      const base = target === null ? Math.round(from) : Math.round(nearest(target, from));
      glideTo(base + direction);
    },
    goTo(index: number) {
      glideTo(nearest(index, position()));
    },
    dragStart() {
      stopGlide();
      this.hold("drag", true);
      return position();
    },
    dragTo: seek,
    dragEnd(to: number) {
      holds.delete("drag");
      glideTo(nearest(to, position()));
    },
    destroy() {
      stopGlide();
      animations.forEach((animation) => animation.cancel());
    },
  };
}
