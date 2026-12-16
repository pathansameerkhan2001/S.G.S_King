"use client";

import { Pause, Play } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import type { ResolvedHeroVideo } from "@/lib/storefront/cms";

type ConnectionInfo = { saveData?: boolean; effectiveType?: string };

/**
 * Homepage hero video. The poster image is always rendered underneath (it is
 * the LCP element, the fallback if the video can't load, and what users with
 * reduced motion or data saver see). The video source is chosen per viewport
 * on the client, so phones never download the desktop file.
 */
export function HeroVideo({ video }: { video: ResolvedHeroVideo }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [source, setSource] = useState<ResolvedHeroVideo["desktop"] | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [userPaused, setUserPaused] = useState(false);

  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: ConnectionInfo }).connection;
    if (conn?.saveData || conn?.effectiveType === "2g" || conn?.effectiveType === "slow-2g") return; // keep the poster
    const wide = window.matchMedia("(min-width: 768px)");
    const choose = () => setSource(wide.matches ? video.desktop : video.mobile);
    choose();
    wide.addEventListener("change", choose);
    return () => wide.removeEventListener("change", choose);
  }, [video.desktop, video.mobile]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !source) return;
    el.load();
    // Reduced motion: load the first frame but never autoplay; the play button stays available.
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!userPaused && !reduceMotion) {
      el.play().catch(() => {
        // Autoplay blocked (e.g. low-power mode): the poster stays and the play button is shown.
        setPlaying(false);
      });
    }
    // Only re-run when the source changes; play/pause is handled by the toggle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  const toggle = () => {
    const el = ref.current;
    if (!el) return;
    if (el.paused) {
      setUserPaused(false);
      el.play().catch(() => setPlaying(false));
    } else {
      setUserPaused(true);
      el.pause();
    }
  };

  const hasText = !!(video.heading || video.subtitle || video.cta);

  return (
    <section aria-label="Featured showcase" className="relative w-full overflow-hidden border-b border-gold/35 bg-cream">
      <div className="relative aspect-[4/3] w-full sm:aspect-[16/9] lg:max-h-[680px]">
        <picture className="absolute inset-0 block size-full">
          <source media="(min-width: 768px)" srcSet={video.desktopPoster} />
          <img
            src={video.mobilePoster}
            alt=""
            fetchPriority="high"
            decoding="async"
            className="block size-full object-cover object-center"
          />
        </picture>

        {source && !failed && (
          <video
            ref={ref}
            muted
            loop
            playsInline
            preload="metadata"
            aria-hidden="true"
            poster={source === video.desktop ? video.desktopPoster : video.mobilePoster}
            onPlaying={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onError={() => setFailed(true)}
            className={`absolute inset-0 size-full object-cover object-center transition-opacity duration-700 ${playing ? "opacity-100" : "opacity-0"}`}
          >
            <source src={source.src} type={source.type} onError={() => setFailed(true)} />
          </video>
        )}

        {hasText && (
          <div className="absolute inset-0 z-10 flex items-end bg-gradient-to-t from-ink/70 via-ink/25 to-transparent sm:items-center sm:bg-gradient-to-r sm:from-ink/65 sm:via-ink/25">
            <div className="mx-auto w-full max-w-[1440px] px-5 pb-8 sm:px-10 sm:pb-0 lg:px-16">
              <div className="max-w-xl text-ivory">
                {video.heading && (
                  <h1 className="font-display text-[2rem] font-bold leading-[1.05] drop-shadow-[0_2px_12px_rgba(0,0,0,0.35)] sm:text-5xl lg:text-[3.6rem]">
                    {video.heading}
                  </h1>
                )}
                {video.subtitle && <p className="mt-2 font-display text-[1.05rem] italic text-ivory/90 sm:mt-3 sm:text-[1.35rem]">{video.subtitle}</p>}
                {video.cta && (
                  <Link
                    href={video.cta.href}
                    className="mt-4 inline-flex h-11 items-center rounded-xl bg-burgundy px-6 font-display text-[1.05rem] font-semibold text-ivory shadow-soft transition-colors hover:bg-maroon-light sm:mt-6 sm:h-12 sm:px-8 sm:text-[1.15rem]"
                  >
                    {video.cta.label}
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}

        {source && !failed && (
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? "Pause background video" : "Play background video"}
            className="absolute bottom-3 right-3 z-20 grid size-10 place-items-center rounded-full border border-gold/60 bg-ivory/90 text-burgundy shadow-soft backdrop-blur-sm hover:bg-burgundy hover:text-ivory sm:bottom-5 sm:right-5"
          >
            {playing ? <Pause aria-hidden="true" className="size-4" /> : <Play aria-hidden="true" className="size-4" />}
          </button>
        )}
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px bg-gradient-to-r from-transparent via-gold/60 to-transparent" />
      </div>
    </section>
  );
}
