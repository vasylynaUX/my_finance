import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Після входу сайт відкривається на «Моїх фінансах» → «План».
  // Старі адреси (до появи розділу «Мої фінанси») ведуть на відповідні вкладки.
  async redirects() {
    return [
      { source: "/", destination: "/finance/plan", permanent: false },
      { source: "/finance", destination: "/finance/plan", permanent: false },
      ...["plan", "overview", "categories", "operations"].map((t) => ({
        source: `/${t}`, destination: `/finance/${t}`, permanent: false,
      })),
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
