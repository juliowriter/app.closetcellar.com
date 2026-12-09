import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Closet Cellar",
    short_name: "Closet Cellar",
    start_url: "/projects",
    display: "standalone",
    background_color: "#f7f2ec",
    theme_color: "#7b1c2e",
    icons: [{ src: "/favicon.png", sizes: "any", type: "image/png" }],
  };
}
