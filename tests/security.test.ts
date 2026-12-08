import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";

import { GET as getPublicMedia } from "@/app/api/media/[...key]/route";
import { saveAnnouncementBarWithDeps, saveHeroSliderWithDeps } from "@/lib/server/cms-service";
import { DEFAULT_ANNOUNCEMENT_BAR_CONFIG, DEFAULT_HERO_SLIDER_CONFIG, DEFAULT_HOMEPAGE_CONFIG } from "@/lib/storefront/cms";
import { proxy } from "@/proxy";

test("Unauthorized callers cannot save Announcement Bar or Hero configuration", async () => {
  let writeCalled = false;

  const annOutcome = await saveAnnouncementBarWithDeps(
    { etag: null, data: DEFAULT_ANNOUNCEMENT_BAR_CONFIG },
    {
      requireSession: async () => null,
      readSettings: async () => ({ data: null, etag: null }),
      writeSettings: async () => {
        writeCalled = true;
      },
      invalidate: () => {},
    },
    (e) => ({ ok: false, message: String(e) }),
  );
  assert.equal(annOutcome.saved, false);
  assert.equal(writeCalled, false);
  if (!annOutcome.saved) {
    assert.match(annOutcome.state.message ?? "", /Unauthorized/i);
  }

  const heroOutcome = await saveHeroSliderWithDeps(
    {
      etag: null,
      data: {
        ...DEFAULT_HERO_SLIDER_CONFIG,
        slides: [
          {
            id: "slide-1",
            desktopImageKey: "media/homepage/2026/12/test.jpg",
            enabled: true,
            published: true,
            displayOrder: 0,
          },
        ],
      },
    },
    {
      requireSession: async () => null,
      readHomepage: async () => ({ data: DEFAULT_HOMEPAGE_CONFIG, etag: null }),
      writeHomepage: async () => {
        writeCalled = true;
      },
      verifyMedia: async () => true,
      invalidate: () => {},
    },
    (e) => ({ ok: false, message: String(e) }),
  );
  assert.equal(heroOutcome.saved, false);
  assert.equal(writeCalled, false);
  if (!heroOutcome.saved) {
    assert.match(heroOutcome.state.message ?? "", /Unauthorized/i);
  }
});

test("Invalid or missing S3 media references cannot be saved in Hero Slider configuration", async () => {
  let writeCalled = false;

  const badFormatOutcome = await saveHeroSliderWithDeps(
    {
      etag: null,
      data: {
        ...DEFAULT_HERO_SLIDER_CONFIG,
        slides: [
          {
            id: "slide-bad",
            desktopImageKey: "config/settings.json",
            enabled: true,
            published: true,
            displayOrder: 0,
          },
        ],
      },
    },
    {
      requireSession: async () => ({ sub: "admin-1" }),
      readHomepage: async () => ({ data: null, etag: null }),
      writeHomepage: async () => {
        writeCalled = true;
      },
      verifyMedia: async () => true,
      invalidate: () => {},
    },
    (e) => ({ ok: false, message: String(e) }),
  );
  assert.equal(badFormatOutcome.saved, false);
  assert.equal(writeCalled, false);

  const missingInS3Outcome = await saveHeroSliderWithDeps(
    {
      etag: null,
      data: {
        ...DEFAULT_HERO_SLIDER_CONFIG,
        slides: [
          {
            id: "slide-missing",
            desktopImageKey: "media/homepage/2026/12/missing-file.jpg",
            enabled: true,
            published: true,
            displayOrder: 0,
          },
        ],
      },
    },
    {
      requireSession: async () => ({ sub: "admin-1" }),
      readHomepage: async () => ({ data: null, etag: null }),
      writeHomepage: async () => {
        writeCalled = true;
      },
      verifyMedia: async () => false,
      invalidate: () => {},
    },
    (e) => ({ ok: false, message: String(e) }),
  );
  assert.equal(missingInS3Outcome.saved, false);
  assert.equal(writeCalled, false);
  if (!missingInS3Outcome.saved) {
    assert.ok(missingInS3Outcome.state.errors?.["slides.0.desktopImageKey"]);
  }
});

test("Admin proxy gate blocks unauthenticated access to /admin/announcement, /admin/hero, and /api/admin/media", () => {
  const announcementReq = new NextRequest("http://localhost:3000/admin/announcement");
  const announcementRes = proxy(announcementReq);
  assert.equal(announcementRes.status, 307);
  assert.match(announcementRes.headers.get("location") ?? "", /\/admin\/login\?next=%2Fadmin%2Fannouncement/);

  const heroReq = new NextRequest("http://localhost:3000/admin/hero");
  const heroRes = proxy(heroReq);
  assert.equal(heroRes.status, 307);
  assert.match(heroRes.headers.get("location") ?? "", /\/admin\/login\?next=%2Fadmin%2Fhero/);

  const mediaApiReq = new NextRequest("http://localhost:3000/api/admin/media", { method: "POST" });
  const mediaApiRes = proxy(mediaApiReq);
  assert.equal(mediaApiRes.status, 401);
});

test("Public media streaming route rejects invalid paths and traversal attempts with 404", async () => {
  const invalidPaths = [
    ["..", "config", "settings.json"],
    ["homepage", "2026", "12", "script.js"],
    ["unknown", "2026", "12", "file.jpg"],
  ];

  for (const segments of invalidPaths) {
    const res = await getPublicMedia(new Request("http://localhost:3000/api/media/test"), {
      params: Promise.resolve({ key: segments }),
    });
    assert.equal(res.status, 404);
  }
});
