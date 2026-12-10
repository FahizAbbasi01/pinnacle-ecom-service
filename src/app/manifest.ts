import type { MetadataRoute } from "next";

/** Lets staff "Add to Home Screen" on their phones and open the app full-screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pinnacle Ecom Service – Office",
    short_name: "Pinnacle Office",
    description: "CRM & HRM for Pinnacle Ecom Service",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f4f7fb",
    theme_color: "#0a2447",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
