import type { MetadataRoute } from "next";

// Встановлений на Android сайт з'являється в меню «Поділитися» і відкриває додавання в «Знахідках».
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Простір",
    short_name: "Простір",
    description: "Особистий план витрат, цілі, вішліст і збережені сайти",
    lang: "uk",
    start_url: "/finance/plan",
    scope: "/",
    display: "standalone",
    background_color: "#0E0F11",
    theme_color: "#0E0F11",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    share_target: { action: "/finds", method: "GET", params: { title: "title", text: "text", url: "url" } },
  };
}
