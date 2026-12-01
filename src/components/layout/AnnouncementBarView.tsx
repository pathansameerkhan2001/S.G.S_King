import { MapPin, Truck } from "lucide-react";
import { Fragment } from "react";

import { GoldFlourish } from "@/components/decor/Ornaments";
import type { AnnouncementBarConfig, AnnouncementBarItem } from "@/lib/admin/schemas";

function ItemIcon({ icon }: { icon: AnnouncementBarItem["icon"] }) {
  if (icon === "truck") {
    return <Truck className="size-[18px] shrink-0" strokeWidth={1.6} aria-hidden="true" />;
  }
  if (icon === "location") {
    return <MapPin className="size-4 shrink-0 text-gold" strokeWidth={1.8} aria-hidden="true" />;
  }
  return null;
}

function Item({ item, useBrandHighlight }: { item: AnnouncementBarItem; useBrandHighlight: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <ItemIcon icon={item.icon} />
      <span
        className={
          item.highlight
            ? `${useBrandHighlight ? "text-gold-soft" : "font-semibold"} underline decoration-gold/70 underline-offset-[5px]`
            : undefined
        }
      >
        {item.label}
      </span>
    </span>
  );
}

const Divider = () => (
  <span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-current opacity-40" />
);

function StaticRow({ items, useBrandHighlight }: { items: AnnouncementBarItem[]; useBrandHighlight: boolean }) {
  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
      {items.map((item, i) => (
        <Fragment key={`${item.id}-${i}`}>
          {i > 0 && (
            <li aria-hidden="true" className="flex">
              <Divider />
            </li>
          )}
          <li>
            <Item item={item} useBrandHighlight={useBrandHighlight} />
          </li>
        </Fragment>
      ))}
    </ul>
  );
}

function MarqueeBar({
  items,
  bgColor,
  durationSeconds,
  heightClass,
  visibilityClass,
  useBrandHighlight,
}: {
  items: AnnouncementBarItem[];
  bgColor: string;
  durationSeconds: number;
  heightClass: string;
  visibilityClass: string;
  useBrandHighlight: boolean;
}) {
  return (
    <div
      className={`ticker relative items-center overflow-hidden font-display text-[0.92rem] ${heightClass} ${visibilityClass}`}
    >
      <div
        className="ticker-track flex w-max animate-marquee items-center"
        style={{ animationDuration: `${durationSeconds}s` }}
      >
        {[0, 1].map((copy) => (
          <ul
            key={copy}
            aria-hidden={copy === 1 ? true : undefined}
            className="flex shrink-0 items-center gap-5 pr-5"
          >
            {items.map((item, idx) => (
              <Fragment key={`${copy}-${item.id}-${idx}`}>
                <li>
                  <Item item={item} useBrandHighlight={useBrandHighlight} />
                </li>
                <li aria-hidden="true">
                  <GoldFlourish className="h-2.5 w-9 text-gold" />
                </li>
              </Fragment>
            ))}
          </ul>
        ))}
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-8"
        style={{ background: `linear-gradient(to right, ${bgColor}, transparent)` }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-8"
        style={{ background: `linear-gradient(to left, ${bgColor}, transparent)` }}
      />
    </div>
  );
}

function ReducedOrStaticMobile({
  items,
  visibilityClass,
}: {
  items: AnnouncementBarItem[];
  visibilityClass: string;
}) {
  const first = items[0];
  const second = items[1];
  return (
    <div
      className={`min-h-9 items-center justify-center gap-2 px-4 py-1.5 font-display text-[0.9rem] ${visibilityClass}`}
    >
      <ItemIcon icon={first.icon} />
      <span className="truncate">{first.label}</span>
      {second && (
        <>
          <span aria-hidden="true" className="text-gold">
            ·
          </span>
          <span className="truncate opacity-90">{second.label}</span>
        </>
      )}
    </div>
  );
}

/**
 * Pure presentation component for the Announcement Bar.
 * Used both on the live storefront and inside the Admin live preview.
 */
export function AnnouncementBarView({
  config,
  forceViewport,
}: {
  config: AnnouncementBarConfig;
  forceViewport?: "desktop" | "mobile";
}) {
  const items = config.items.filter((item) => item.label.trim().length > 0);
  if (!config.enabled || items.length === 0) return null;

  const duration = Math.min(60, Math.max(12, config.scrollDurationSeconds || 32));
  const useBrandHighlight = config.bgColor.toLowerCase() === "#650a16";
  const style = {
    backgroundColor: config.bgColor,
    color: config.textColor,
  };

  if (forceViewport === "desktop") {
    return (
      <section
        aria-label="Store highlights"
        style={style}
        className="relative [background-image:linear-gradient(180deg,rgb(255_255_255/0.04),transparent)]"
      >
        {config.displayMode === "scrolling" ? (
          <MarqueeBar
            items={items}
            bgColor={config.bgColor}
            durationSeconds={duration}
            heightClass="h-11"
            visibilityClass="flex"
            useBrandHighlight={useBrandHighlight}
          />
        ) : (
          <div className="mx-auto flex min-h-11 max-w-[1440px] items-center justify-center gap-5 px-6 py-1.5 font-display text-[0.98rem] tracking-[0.01em]">
            <GoldFlourish className="h-3 w-14 shrink-0 text-gold" />
            <StaticRow items={items} useBrandHighlight={useBrandHighlight} />
            <GoldFlourish className="h-3 w-14 shrink-0 text-gold" />
          </div>
        )}
      </section>
    );
  }

  if (forceViewport === "mobile") {
    return (
      <section
        aria-label="Store highlights"
        style={style}
        className="relative [background-image:linear-gradient(180deg,rgb(255_255_255/0.04),transparent)]"
      >
        {config.displayMode === "static" ? (
          <ReducedOrStaticMobile items={items} visibilityClass="flex" />
        ) : (
          <>
            <MarqueeBar
              items={items}
              bgColor={config.bgColor}
              durationSeconds={duration}
              heightClass="h-9"
              visibilityClass="hidden motion-safe:flex"
              useBrandHighlight={useBrandHighlight}
            />
            <ReducedOrStaticMobile items={items} visibilityClass="hidden motion-reduce:flex" />
          </>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label="Store highlights"
      style={style}
      className="relative [background-image:linear-gradient(180deg,rgb(255_255_255/0.04),transparent)]"
    >
      {config.displayMode === "static" && (
        <>
          <div className="mx-auto hidden min-h-11 max-w-[1440px] items-center justify-center gap-5 px-6 py-1.5 font-display text-[0.98rem] tracking-[0.01em] lg:flex">
            <GoldFlourish className="h-3 w-14 shrink-0 text-gold" />
            <StaticRow items={items} useBrandHighlight={useBrandHighlight} />
            <GoldFlourish className="h-3 w-14 shrink-0 text-gold" />
          </div>
          <ReducedOrStaticMobile items={items} visibilityClass="flex lg:hidden" />
        </>
      )}

      {config.displayMode === "scrolling" && (
        <>
          <MarqueeBar
            items={items}
            bgColor={config.bgColor}
            durationSeconds={duration}
            heightClass="h-9 lg:h-11"
            visibilityClass="hidden motion-safe:flex"
            useBrandHighlight={useBrandHighlight}
          />
          <div className="mx-auto hidden min-h-11 max-w-[1440px] items-center justify-center gap-5 px-6 py-1.5 font-display text-[0.98rem] tracking-[0.01em] motion-reduce:lg:flex">
            <GoldFlourish className="h-3 w-14 shrink-0 text-gold" />
            <StaticRow items={items} useBrandHighlight={useBrandHighlight} />
            <GoldFlourish className="h-3 w-14 shrink-0 text-gold" />
          </div>
          <ReducedOrStaticMobile items={items} visibilityClass="hidden motion-reduce:flex lg:hidden!" />
        </>
      )}

      {config.displayMode === "auto" && (
        <>
          <div className="mx-auto hidden min-h-11 max-w-[1440px] items-center justify-center gap-5 px-6 py-1.5 font-display text-[0.98rem] tracking-[0.01em] lg:flex">
            <GoldFlourish className="h-3 w-14 shrink-0 text-gold" />
            <StaticRow items={items} useBrandHighlight={useBrandHighlight} />
            <GoldFlourish className="h-3 w-14 shrink-0 text-gold" />
          </div>
          <MarqueeBar
            items={items}
            bgColor={config.bgColor}
            durationSeconds={duration}
            heightClass="h-9"
            visibilityClass="hidden motion-safe:flex lg:hidden!"
            useBrandHighlight={useBrandHighlight}
          />
          <ReducedOrStaticMobile items={items} visibilityClass="hidden motion-reduce:flex lg:hidden!" />
        </>
      )}
    </section>
  );
}
