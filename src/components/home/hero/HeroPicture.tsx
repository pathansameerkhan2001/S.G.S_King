import { getImageProps } from "next/image";

const optimizable = (src: string) => src.startsWith("/") && !src.endsWith(".svg");

/**
 * Art-directed, full-width hero image: separate desktop and mobile sources, each
 * served through the Next.js image optimizer as a responsive AVIF/WebP srcset
 * (instead of the multi-megabyte originals). Only the first slide is eager/high
 * priority; the rest lazy-load.
 */
export function HeroPicture({
  desktopSrc,
  mobileSrc,
  alt,
  eager = false,
  className = "block size-full object-cover object-center",
}: {
  desktopSrc: string;
  mobileSrc: string;
  alt: string;
  eager?: boolean;
  className?: string;
}) {
  const common = { alt, fill: true, sizes: "100vw", quality: 75 } as const;
  const desktop = optimizable(desktopSrc) ? getImageProps({ ...common, src: desktopSrc }).props : null;
  const mobile = optimizable(mobileSrc) ? getImageProps({ ...common, src: mobileSrc }).props : null;

  return (
    <picture className="block size-full">
      <source media="(min-width: 768px)" srcSet={desktop?.srcSet ?? desktopSrc} sizes={desktop ? "100vw" : undefined} />
      <img
        src={mobile?.src ?? mobileSrc}
        srcSet={mobile?.srcSet}
        sizes={mobile ? "100vw" : undefined}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        decoding="async"
        className={className}
      />
    </picture>
  );
}
