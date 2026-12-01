import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { AnnouncementBarView } from "@/components/layout/AnnouncementBarView";
import { DEFAULT_STORE_SETTINGS } from "@/lib/admin/defaults";
import { announcementBarInput, type AnnouncementBarConfig, type StoreSettings } from "@/lib/admin/schemas";
import { saveAnnouncementBarWithDeps } from "@/lib/server/cms-service";
import { ConflictError } from "@/lib/server/repo/dynamo";
import { DEFAULT_ANNOUNCEMENT_BAR_CONFIG, resolveAnnouncementBarConfig } from "@/lib/storefront/cms";

test("Announcement Bar defaults match existing brand highlights", () => {
  const resolved = resolveAnnouncementBarConfig(null);
  assert.equal(resolved.enabled, true);
  assert.equal(resolved.displayMode, "auto");
  assert.equal(resolved.bgColor, "#650a16");
  assert.equal(resolved.textColor, "#fff9f0");
  assert.ok(resolved.items.length >= 4);
  assert.equal(resolved.items[0]?.label, "Pan India Delivery");
});

test("Announcement Bar migrates legacy string array settings cleanly", () => {
  const legacySettings: StoreSettings = {
    ...DEFAULT_STORE_SETTINGS,
    announcementBar: undefined,
    announcement: ["Ugadi Special Combos", "Free Delivery Above ₹999"],
  };
  const resolved = resolveAnnouncementBarConfig(legacySettings);
  assert.equal(resolved.enabled, true);
  assert.deepEqual(
    resolved.items.map((i) => i.label),
    ["Ugadi Special Combos", "Free Delivery Above ₹999"],
  );
});

test("Announcement Bar renders enabled state across desktop and mobile", () => {
  const config: AnnouncementBarConfig = {
    ...DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
    enabled: true,
    bgColor: "#35170f",
    textColor: "#fff9f0",
    items: [
      { id: "m1", label: "Fresh Kadapa Dry Fruits", icon: "truck", highlight: false },
      { id: "m2", label: "Festive Gift Boxes Open", icon: "location", highlight: true },
    ],
  };
  const desktopHtml = renderToStaticMarkup(
    React.createElement(AnnouncementBarView, { config, forceViewport: "desktop" }),
  );
  const mobileHtml = renderToStaticMarkup(
    React.createElement(AnnouncementBarView, { config, forceViewport: "mobile" }),
  );

  assert.match(desktopHtml, /Fresh Kadapa Dry Fruits/);
  assert.match(desktopHtml, /Festive Gift Boxes Open/);
  assert.match(desktopHtml, /background-color:#35170f/i);
  assert.match(mobileHtml, /Fresh Kadapa Dry Fruits/);
  assert.match(mobileHtml, /animate-marquee/);
});

test("Announcement Bar renders nothing when disabled or when all messages are empty", () => {
  const disabledHtml = renderToStaticMarkup(
    React.createElement(AnnouncementBarView, {
      config: { ...DEFAULT_ANNOUNCEMENT_BAR_CONFIG, enabled: false },
    }),
  );
  assert.equal(disabledHtml, "");

  const emptyHtml = renderToStaticMarkup(
    React.createElement(AnnouncementBarView, {
      config: {
        ...DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
        enabled: true,
        items: [{ id: "blank", label: "   ", icon: "none", highlight: false }],
      },
    }),
  );
  assert.equal(emptyHtml, "");
});

test("Announcement Bar validation rejects blank item text and invalid colors", () => {
  const blankRes = announcementBarInput.safeParse({
    ...DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
    items: [{ id: "m1", label: "   ", icon: "none", highlight: false }],
  });
  assert.equal(blankRes.success, false);

  const colorRes = announcementBarInput.safeParse({
    ...DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
    bgColor: "red",
  });
  assert.equal(colorRes.success, false);
});

test("Announcement Bar persistence updates settings non-destructively and invalidates cache", async () => {
  let savedDoc: StoreSettings | null = null;
  let savedEtag: string | null = null;
  let invalidated = false;

  const existing: StoreSettings = {
    ...DEFAULT_STORE_SETTINGS,
    storeName: "S.G.S King Foods Kadapa",
    codEnabled: true,
  };

  const outcome = await saveAnnouncementBarWithDeps(
    {
      etag: "etag-1",
      data: {
        enabled: true,
        displayMode: "scrolling",
        scrollDurationSeconds: 24,
        bgColor: "#650a16",
        textColor: "#fff9f0",
        items: [
          { id: "a1", label: "New Harvest Almonds", icon: "truck", highlight: false },
          { id: "a2", label: "Kadapa Authentic Sweets", icon: "location", highlight: true },
        ],
      },
    },
    {
      requireSession: async () => ({ sub: "admin-1", email: "admin@sgskingfoods.com" }),
      readSettings: async () => ({ data: existing, etag: "etag-1" }),
      writeSettings: async (doc, expectedEtag) => {
        savedDoc = doc;
        savedEtag = expectedEtag;
      },
      invalidate: () => {
        invalidated = true;
      },
    },
    (e) => ({ ok: false, message: String(e) }),
  );

  assert.equal(outcome.saved, true);
  assert.equal(savedEtag, "etag-1");
  assert.equal(invalidated, true);
  assert.ok(savedDoc);
  const written = savedDoc as StoreSettings;
  assert.equal(written.storeName, "S.G.S King Foods Kadapa");
  assert.equal(written.codEnabled, true);
  assert.equal(written.announcementBar?.displayMode, "scrolling");
  assert.equal(written.announcementBar?.scrollDurationSeconds, 24);
  assert.deepEqual(written.announcement, ["New Harvest Almonds", "Kadapa Authentic Sweets"]);
});

test("Announcement Bar persistence detects concurrent ETag conflict", async () => {
  const outcome = await saveAnnouncementBarWithDeps(
    { etag: "stale-etag", data: DEFAULT_ANNOUNCEMENT_BAR_CONFIG },
    {
      requireSession: async () => ({ sub: "admin-1" }),
      readSettings: async () => ({ data: DEFAULT_STORE_SETTINGS, etag: "newer-etag" }),
      writeSettings: async () => {
        throw new ConflictError("conflict");
      },
      invalidate: () => {},
    },
    (e) => ({ ok: false, message: (e as Error).message }),
  );

  assert.equal(outcome.saved, false);
  if (!outcome.saved) {
    assert.match(outcome.state.message ?? "", /changed by someone else/i);
  }
});
