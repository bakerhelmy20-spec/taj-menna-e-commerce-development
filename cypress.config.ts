import { defineConfig } from "cypress";

export default defineConfig({
  e2e: {
    baseUrl: "https://v0-taj-meenna.vercel.app",
    viewportWidth: 1280,
    viewportHeight: 800,
    defaultCommandTimeout: 10000,
    setupNodeEvents(on, config) {
      // implement node event listeners here
    },
  },
});