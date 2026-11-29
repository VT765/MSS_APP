import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // VITE_* settings plus the Google key under the name GOOGLE_API_KEY (nothing else starting with GOOGLE_)
  envPrefix: ["VITE_", "GOOGLE_API_KEY"],
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "Maruti Sales & Service",
        short_name: "Maruti",
        description: "Service visits, PM and signed reports for bank branches and ATMs",
        theme_color: "#1E3A8A",
        background_color: "#1E3A8A",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        navigateFallback: "/index.html",
        // include the PDF viewer's worker (.mjs) so reports open offline too
        globPatterns: ["**/*.{js,mjs,css,html,svg,png,webmanifest}"],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // Never cache Supabase API calls; data must always be live
        runtimeCaching: [],
        // phone notifications (push + tap to open the job)
        importScripts: ["/push-sw.js"],
      },
    }),
  ],
});
