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
