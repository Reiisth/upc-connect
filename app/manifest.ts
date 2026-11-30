import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/portal",
    name: "UPC Connect",
    short_name: "UPC Connect",
    start_url: "/portal",
    scope: "/",
    display: "standalone",
    background_color: "#eef3fb",
    theme_color: "#203264",
    icons: [
      { src: "/home-screen/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/home-screen/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/home-screen/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
