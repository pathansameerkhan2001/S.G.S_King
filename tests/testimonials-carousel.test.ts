import assert from "node:assert/strict";
import test from "node:test";

import { copiesNeeded, loopTranslate, snapOffset } from "@/lib/storefront/carousel-loop";

test("the track moves right as the offset grows and wraps by exactly one set", () => {
  assert.equal(loopTranslate(0, 900), -900);
  assert.equal(loopTranslate(10, 900), -890);
  // One full set later the picture is identical, so the wrap cannot be seen.
  assert.equal(loopTranslate(900, 900), loopTranslate(0, 900));
  assert.equal(loopTranslate(-10, 900), loopTranslate(890, 900));
  assert.equal(loopTranslate(5, 0), 0);
});

test("no blank space at any position, for any number of reviews and screen width", () => {
  for (const viewport of [256, 358, 704, 944, 1280]) {
    for (const setWidth of [270, 640, 981, 5000]) {
      const width = copiesNeeded(viewport, setWidth) * setWidth;
      for (let offset = -2 * setWidth; offset <= 2 * setWidth; offset += 7) {
        const x = loopTranslate(offset, setWidth);
        assert.ok(x < 0 && x >= -setWidth, "left edge covered");
        assert.ok(x + width >= viewport, "right edge covered");
      }
    }
  }
});

test("arrows land on a card edge and repeated clicks add up", () => {
  assert.equal(snapOffset(0, 300, 1), -300);
  assert.equal(snapOffset(0, 300, -1), 300);
  assert.equal(snapOffset(130, 300, 1), -300);
  assert.equal(snapOffset(170, 300, -1), 600);
  assert.equal(snapOffset(snapOffset(0, 300, 1), 300, 1), -600);
});
