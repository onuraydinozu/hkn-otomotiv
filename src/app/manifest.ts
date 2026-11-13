import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "HKN Otomotiv Portal",
    short_name: "HKN Portal",
    description: "HKN Otomotiv kurumsal yedek parça, barkodlu raf ve stok takip platformu.",
    start_url: "/",
    display: "standalone",
    background_color: "#0E131F",
    theme_color: "#0E131F",
    orientation: "portrait",
    icons: [
      {
        src: "/icon.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
