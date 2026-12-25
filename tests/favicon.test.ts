import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import manifest from "@/app/manifest";

const root = path.resolve(import.meta.dirname, "..");
const pngSize = (b: Buffer) => {
  assert.equal(b.toString("latin1", 1, 4), "PNG");
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

test("favicon.ico holds 16, 32 and 48 px images", () => {
  const ico = readFileSync(path.join(root, "src/app/favicon.ico"));
  const sizes = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
    const entry = 6 + 16 * i;
    const start = ico.readUInt32LE(entry + 12);
    return pngSize(ico.subarray(start, start + ico.readUInt32LE(entry + 8)))[0];
  });
  assert.deepEqual(sizes, [16, 32, 48]);
});

test("icon.png is square and a multiple of 48 px, as Google Search asks", () => {
  const [w, h] = pngSize(readFileSync(path.join(root, "src/app/icon.png")));
  assert.equal(w, h);
  assert.equal(w % 48, 0);
});

test("every manifest icon exists at its declared size", () => {
  for (const icon of manifest().icons ?? []) {
    const file = path.join(root, "public", icon.src);
    assert.ok(existsSync(file), icon.src);
    assert.equal(pngSize(readFileSync(file)).join("x"), icon.sizes);
  }
});

test("icons are declared only through the app/ file conventions (no duplicates)", () => {
  assert.doesNotMatch(readFileSync(path.join(root, "src/app/layout.tsx"), "utf8"), /\bicons:|rel="icon"/);
  assert.equal(existsSync(path.join(root, "public/favicon.ico")), false);
});
