import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      manifest: {
        name: "Gym workout tracker",
        short_name: "Workout",
        theme_color: "#234fd1",
        background_color: "#f7f8f5",
        display: "standalone",
        icons: [
          {
            src: "/icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,woff2,ttf}"],
        navigateFallbackDenylist: [/^\/__/],
        // Photos are cached on first view rather than precached, so the install stays small.
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && url.pathname.startsWith("/exercise-images/"),
            handler: "CacheFirst",
            options: {
              cacheName: "exercise-images",
              expiration: {
                maxEntries: 400,
                maxAgeSeconds: 90 * 24 * 60 * 60,
              },
              // Only successful responses are stored, so a missing photo is never cached.
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url, sameOrigin }) =>
              // Exactly the dataset: a prefix would also catch the /food/... app routes.
              sameOrigin && url.pathname === "/food/usda-sr-legacy.v1.json",
            handler: "CacheFirst",
            options: {
              cacheName: "food-db",
              expiration: { maxEntries: 5 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  build: {
    // Firestore's core is a single ESM module, so its chunk cannot be split below 500 kB.
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "firebase-firestore",
              test: /node_modules[\\/](@firebase[\\/]firestore|firebase[\\/]firestore)[\\/]/,
            },
            {
              // Loaded only when a meal is read, so it stays out of the startup chunks.
              name: "firebase-ai",
              test: /node_modules[\\/](@firebase[\\/]ai|firebase[\\/]ai)[\\/]/,
            },
            {
              name: "firebase-core",
              test: /node_modules[\\/](@firebase|firebase)[\\/]/,
            },
            {
              name: "react",
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
            },
          ],
        },
      },
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    testTimeout: 20000,
    hookTimeout: 30000,
    fileParallelism: false,
  },
});
