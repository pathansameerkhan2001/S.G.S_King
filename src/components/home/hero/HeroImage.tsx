"use client";

import { motion } from "framer-motion";
import Image from "next/image";

import type { HeroConfig } from "@/lib/admin/schemas";
import {
  heroFocalPointClass,
  heroOverlayClass,
  resolveHeroMedia,
  type ResolvedMediaSlot,
} from "@/lib/storefront/cms";

function MediaElement({
  slot,
  objectClass,
  sizes,
  preload = false,
}: {
  slot: ResolvedMediaSlot;
  objectClass: string;
  sizes: string;
  preload?: boolean;
}) {
  if (slot.type === "video") {
    return (
      <video
        key={slot.src}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        poster={slot.posterSrc}
        aria-label={slot.alt}
        className={`absolute inset-0 size-full object-cover ${objectClass}`}
      >
        <source src={slot.src} type={slot.mimeType ?? "video/mp4"} />
      </video>
    );
  }

  return (
    <Image
      src={slot.src}
      alt={slot.alt}
      fill
      preload={preload}
      unoptimized={!slot.isDefaultAsset}
      sizes={sizes}
      className={`object-cover ${objectClass}`}
    />
  );
}

/**
 * Product still-life or promotional video.
 * Below `lg` it sits under the copy, fading in from the top;
 * from `lg` up it fills the media side and fades smoothly into the cream backdrop.
 */
export function HeroImage({
  config,
  resolveMediaUrl,
}: {
  config: HeroConfig;
  resolveMediaUrl?: (key?: string) => string | undefined;
}) {
  const { desktop, mobile } = resolveHeroMedia(config, resolveMediaUrl);
  const mediaLeft = config.textPlacement === "media-left";
  const overlayClass = heroOverlayClass(config.overlayStrength);

  const sameMedia =
    desktop.type === mobile.type &&
    desktop.src === mobile.src &&
    desktop.posterSrc === mobile.posterSrc;

  const mobilePos = heroFocalPointClass(config.focalPoint, false);
  const desktopPos = heroFocalPointClass(config.focalPoint, true);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 1.02 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
      className={[
        "relative -mt-6 aspect-[5/4] w-full sm:-mt-8 sm:aspect-[16/10] md:aspect-[16/9]",
        "[mask-image:linear-gradient(to_bottom,transparent_0%,#000_20%)]",
        "lg:absolute lg:inset-y-0 lg:mt-0 lg:aspect-auto lg:w-[56%] xl:w-[58%]",
        mediaLeft
          ? "lg:left-0 lg:[mask-image:linear-gradient(to_left,transparent_0%,rgb(0_0_0/0.55)_10%,#000_24%)]"
          : "lg:right-0 lg:[mask-image:linear-gradient(to_right,transparent_0%,rgb(0_0_0/0.55)_10%,#000_24%)]",
      ].join(" ")}
    >
      {sameMedia ? (
        <MediaElement
          slot={desktop}
          objectClass={`${mobilePos} lg:${desktopPos}`}
          sizes="(min-width: 1280px) 58vw, (min-width: 1024px) 56vw, 100vw"
          preload
        />
      ) : (
        <>
          <div className="absolute inset-0 lg:hidden">
            <MediaElement slot={mobile} objectClass={mobilePos} sizes="100vw" preload />
          </div>
          <div className="absolute inset-0 hidden lg:block">
            <MediaElement
              slot={desktop}
              objectClass={desktopPos}
              sizes="(min-width: 1280px) 58vw, 56vw"
              preload
            />
          </div>
        </>
      )}

      {/* Vignette / overlay to tie media into the palette */}
      {overlayClass && <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${overlayClass}`} />}
    </motion.div>
  );
}
