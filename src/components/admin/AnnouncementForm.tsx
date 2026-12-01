"use client";

import { ArrowDown, ArrowUp, Monitor, Plus, RotateCcw, Smartphone, Trash2 } from "lucide-react";
import { startTransition, useActionState, useEffect, useState } from "react";

import { AnnouncementBarView } from "@/components/layout/AnnouncementBarView";
import type { AnnouncementBarConfig, AnnouncementBarItem } from "@/lib/admin/schemas";
import { DEFAULT_ANNOUNCEMENT_BAR_CONFIG } from "@/lib/storefront/cms";

import { FieldError, FormMessage, initialActionState, inputClass, labelClass, SubmitButton, Toggle, type ActionState } from "./forms";
import { Badge, Card, secondaryButton } from "./ui";

const move = <T,>(list: T[], i: number, d: -1 | 1) => {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};

const COLOR_PRESETS = [
  { name: "Brand Burgundy", bg: "#650a16", text: "#fff9f0" },
  { name: "Warm Ink", bg: "#35170f", text: "#fff9f0" },
  { name: "Gold Pale", bg: "#fbefd2", text: "#35170f" },
] as const;

export function AnnouncementForm({
  action,
  initial,
  etag,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  initial: AnnouncementBarConfig;
  etag: string | null;
}) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  const [config, setConfig] = useState<AnnouncementBarConfig>(initial);
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");

  const isDirty = JSON.stringify(config) !== JSON.stringify(initial);

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  const updateItem = (index: number, patch: Partial<AnnouncementBarItem>) => {
    setConfig((c) => ({
      ...c,
      items: c.items.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    }));
  };

  const addItem = () => {
    if (config.items.length >= 8) return;
    setConfig((c) => ({
      ...c,
      items: [
        ...c.items,
        {
          id: `msg-${Date.now().toString(36)}`,
          label: "",
          icon: "none",
          highlight: false,
        },
      ],
    }));
  };

  return (
    <form
      noValidate
      aria-busy={pending || undefined}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData();
        fd.set("payload", JSON.stringify({ etag, data: config }));
        startTransition(() => formAction(fd));
      }}
      className="max-w-5xl space-y-5"
    >
      <FormMessage state={state} />

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.3rem] font-bold text-burgundy">Live preview</h2>
            <p className="font-sans text-xs text-umber">Updates as you edit. Save to publish to the storefront.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isDirty && <Badge tone="warn">Unsaved changes</Badge>}
            <div className="inline-flex rounded-xl border border-gold/45 bg-cream/60 p-1" role="group" aria-label="Preview device">
              <button
                type="button"
                onClick={() => setPreviewViewport("desktop")}
                aria-pressed={previewViewport === "desktop"}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-sans text-xs font-semibold ${
                  previewViewport === "desktop" ? "bg-burgundy text-ivory" : "text-ink hover:bg-gold-pale"
                }`}
              >
                <Monitor aria-hidden="true" className="size-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport("mobile")}
                aria-pressed={previewViewport === "mobile"}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-sans text-xs font-semibold ${
                  previewViewport === "mobile" ? "bg-burgundy text-ivory" : "text-ink hover:bg-gold-pale"
                }`}
              >
                <Smartphone aria-hidden="true" className="size-3.5" />
                Mobile
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gold/30 bg-cream/50 p-4">
          <div className={previewViewport === "mobile" ? "mx-auto max-w-[390px] overflow-hidden rounded-lg border border-gold/40 shadow-sm" : "overflow-hidden rounded-lg border border-gold/40 shadow-sm"}>
            {!config.enabled ? (
              <p className="bg-ivory px-4 py-3 text-center font-sans text-xs text-umber">
                Announcement bar is currently disabled and will be hidden on the storefront.
              </p>
            ) : config.items.every((i) => !i.label.trim()) ? (
              <p className="bg-ivory px-4 py-3 text-center font-sans text-xs text-umber">
                Add at least one non-empty announcement message to preview the bar.
              </p>
            ) : (
              <AnnouncementBarView config={config} forceViewport={previewViewport} />
            )}
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-[1.3rem] font-bold text-burgundy">Visibility &amp; behavior</h2>
            <p className="font-sans text-xs text-umber">
              Control whether the top bar appears and how messages animate across desktop and mobile.
            </p>
          </div>
          <Toggle
            label="Enable announcement bar"
            checked={config.enabled}
            onChange={(v) => setConfig((c) => ({ ...c, enabled: v }))}
          />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="ann-mode" className={labelClass}>
              Display mode
            </label>
            <select
              id="ann-mode"
              value={config.displayMode}
              onChange={(e) => setConfig((c) => ({ ...c, displayMode: e.target.value as AnnouncementBarConfig["displayMode"] }))}
              className={inputClass}
            >
              <option value="auto">Auto (Static desktop, ticker mobile)</option>
              <option value="static">Static on all screens</option>
              <option value="scrolling">Scrolling ticker on all screens</option>
            </select>
          </div>

          {config.displayMode !== "static" && (
            <div>
              <label htmlFor="ann-speed" className={labelClass}>
                Scroll duration (seconds)
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="ann-speed"
                  type="range"
                  min={12}
                  max={60}
                  step={2}
                  value={config.scrollDurationSeconds}
                  onChange={(e) => setConfig((c) => ({ ...c, scrollDurationSeconds: Number(e.target.value) }))}
                  className="w-full accent-[#650a16]"
                />
                <span className="w-10 shrink-0 text-right font-mono text-xs font-semibold text-ink">
                  {config.scrollDurationSeconds}s
                </span>
              </div>
              <p className="mt-1 font-sans text-xs text-umber">Lower = faster marquee movement.</p>
            </div>
          )}
        </div>

        <div className="mt-5 grid gap-4 border-t border-gold/20 pt-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ann-bg" className={labelClass}>
              Background color
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Pick background color"
                value={/^#[0-9a-fA-F]{6}$/.test(config.bgColor) ? config.bgColor : "#650a16"}
                onChange={(e) => setConfig((c) => ({ ...c, bgColor: e.target.value }))}
                className="h-11 w-14 cursor-pointer rounded-xl border border-gold/45 bg-ivory p-1"
              />
              <input
                id="ann-bg"
                value={config.bgColor}
                onChange={(e) => setConfig((c) => ({ ...c, bgColor: e.target.value }))}
                placeholder="#650a16"
                className={`${inputClass} font-mono`}
              />
            </div>
            <FieldError state={state} name="bgColor" />
          </div>

          <div>
            <label htmlFor="ann-text" className={labelClass}>
              Text color
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Pick text color"
                value={/^#[0-9a-fA-F]{6}$/.test(config.textColor) ? config.textColor : "#fff9f0"}
                onChange={(e) => setConfig((c) => ({ ...c, textColor: e.target.value }))}
                className="h-11 w-14 cursor-pointer rounded-xl border border-gold/45 bg-ivory p-1"
              />
              <input
                id="ann-text"
                value={config.textColor}
                onChange={(e) => setConfig((c) => ({ ...c, textColor: e.target.value }))}
                placeholder="#fff9f0"
                className={`${inputClass} font-mono`}
              />
            </div>
            <FieldError state={state} name="textColor" />
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <span className="font-sans text-xs font-semibold text-umber">Brand presets:</span>
            {COLOR_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => setConfig((c) => ({ ...c, bgColor: preset.bg, textColor: preset.text }))}
                className="inline-flex h-8 items-center gap-2 rounded-full border border-gold/45 bg-ivory px-3 font-sans text-xs font-semibold text-ink hover:border-burgundy"
              >
                <span className="size-3 rounded-full border border-ink/20" style={{ backgroundColor: preset.bg }} />
                {preset.name}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[1.3rem] font-bold text-burgundy">Announcement messages</h2>
            <p className="font-sans text-xs text-umber">
              Add up to 8 short highlights. Use arrows to set display order.
            </p>
          </div>
          <button
            type="button"
            onClick={addItem}
            disabled={config.items.length >= 8}
            className={secondaryButton}
          >
            <Plus aria-hidden="true" className="size-4" />
            Add message
          </button>
        </div>

        {config.items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gold/45 p-5 text-center font-sans text-sm text-umber">
            No messages configured. Click “Add message” above or restore defaults.
          </p>
        ) : (
          <ol className="space-y-3">
            {config.items.map((item, i) => (
              <li key={item.id} className="rounded-xl border border-gold/30 bg-cream/30 p-3.5">
                <div className="grid gap-3 lg:grid-cols-[1fr_160px_auto_auto]">
                  <div>
                    <label htmlFor={`ann-item-${i}`} className={labelClass}>
                      Message {i + 1} *
                    </label>
                    <input
                      id={`ann-item-${i}`}
                      value={item.label}
                      maxLength={120}
                      placeholder="e.g. Pan India Delivery"
                      onChange={(e) => updateItem(i, { label: e.target.value })}
                      className={inputClass}
                    />
                    <FieldError state={state} name={`items.${i}.label`} />
                  </div>

                  <div>
                    <label htmlFor={`ann-icon-${i}`} className={labelClass}>
                      Icon
                    </label>
                    <select
                      id={`ann-icon-${i}`}
                      value={item.icon}
                      onChange={(e) => updateItem(i, { icon: e.target.value as AnnouncementBarItem["icon"] })}
                      className={inputClass}
                    >
                      <option value="none">None</option>
                      <option value="truck">Delivery truck</option>
                      <option value="location">Location pin</option>
                    </select>
                  </div>

                  <div className="flex items-end">
                    <Toggle
                      label="Gold highlight"
                      checked={item.highlight}
                      onChange={(v) => updateItem(i, { highlight: v })}
                    />
                  </div>

                  <div className="flex items-end justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, items: move(c.items, i, -1) }))}
                      disabled={i === 0}
                      aria-label={`Move message ${i + 1} up`}
                      className="grid size-10 place-items-center rounded-lg hover:bg-gold-pale disabled:opacity-30"
                    >
                      <ArrowUp aria-hidden="true" className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, items: move(c.items, i, 1) }))}
                      disabled={i === config.items.length - 1}
                      aria-label={`Move message ${i + 1} down`}
                      className="grid size-10 place-items-center rounded-lg hover:bg-gold-pale disabled:opacity-30"
                    >
                      <ArrowDown aria-hidden="true" className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfig((c) => ({ ...c, items: c.items.filter((_, idx) => idx !== i) }))}
                      aria-label={`Delete message ${i + 1}`}
                      className="grid size-10 place-items-center rounded-lg text-burgundy hover:bg-[#fde8e6]"
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={pending}>Save announcement bar</SubmitButton>
          {isDirty && (
            <button
              type="button"
              onClick={() => setConfig(initial)}
              className={secondaryButton}
            >
              <RotateCcw aria-hidden="true" className="size-4" />
              Cancel unsaved edits
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setConfig(DEFAULT_ANNOUNCEMENT_BAR_CONFIG)}
          className={secondaryButton}
        >
          Restore brand defaults
        </button>
      </div>
    </form>
  );
}
