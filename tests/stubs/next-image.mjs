import React from "react";

export default function Image({ src, alt, ...rest }) {
  const { fill, preload, unoptimized, sizes, ...imgProps } = rest;
  void fill;
  void preload;
  void unoptimized;
  void sizes;
  return React.createElement("img", {
    src: typeof src === "string" ? src : src?.src ?? "",
    alt: alt ?? "",
    ...imgProps,
  });
}

/** Mirrors the default loader's URL shape: /_next/image?url=…&w=…&q=… */
export function getImageProps({ src, alt, sizes, quality = 75, fill, width, height, ...rest }) {
  void fill;
  void width;
  void height;
  const url = (w) => `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=${quality}`;
  const widths = [640, 750, 828, 1080, 1200, 1920, 2048, 3840];
  return {
    props: { ...rest, alt, sizes, src: url(3840), srcSet: widths.map((w) => `${url(w)} ${w}w`).join(", ") },
  };
}
