/**
 * Position maths for the endless reviews carousel. `offset` is how far the track has
 * travelled in px (positive = rightwards); `step` is one card plus its gap and
 * `setWidth` is the width of all cards once (step × number of cards).
 */

/** Track translateX for an offset, always in [-setWidth, 0), so the left edge is never empty. */
export function loopTranslate(offset: number, setWidth: number): number {
  if (setWidth <= 0) return 0;
  return (((offset % setWidth) + setWidth) % setWidth) - setWidth;
}

/** Copies of the card set needed to fill the viewport at every translate above. */
export function copiesNeeded(viewportWidth: number, setWidth: number): number {
  if (setWidth <= 0) return 1;
  return Math.ceil(viewportWidth / setWidth) + 1;
}

/** Card-aligned offset one card away: 1 = next (cards move left), -1 = previous. */
export function snapOffset(from: number, step: number, direction: 1 | -1): number {
  return (Math.round(from / step) - direction) * step;
}
