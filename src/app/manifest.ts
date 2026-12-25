import type { MetadataRoute } from "next";

/** Name and icons used when a customer adds the site to their phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "S.G.S King Foods",
    short_name: "SGS King",
    description: "Traditional sweets, laddus, honey, dry fruits and masalas from Kadapa, Rayalaseema.",
    start_url: "/",
    // Shortcuts open in the normal browser, so checkout and payments behave exactly as they do today.
    display: "browser",
    background_color: "#FFF9F0",
    theme_color: "#650A16",
    icons: [
      { src: "/icons/sgs-king-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/sgs-king-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/sgs-king-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
