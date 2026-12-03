import type { MetadataRoute } from "next";

// Ícones de app (favicon da marca VELO). Tema claro sempre (globals.css).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "VELO",
    short_name: "VELO",
    display: "standalone",
    start_url: "/pt",
    background_color: "#FFFFFF",
    theme_color: "#FFFFFF",
    icons: [
      { src: "/marca/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/marca/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
