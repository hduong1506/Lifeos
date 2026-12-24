import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LIFEOS — HD-STUDIO",
    short_name: "LIFEOS",
    description: "Hệ điều hành cá nhân & Bản đồ tri thức NEXUS thuộc hệ sinh thái HD-STUDIO.",
    start_url: "/overview",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#0C0D0C",
    theme_color: "#0C0D0C",
    lang: "vi",
    categories: ["productivity", "education", "finance"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
