import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4179";
export default defineConfig({
  testDir: "./e2e",
  forbidOnly: true,
  outputDir: `${process.env.QA_RESULTS ?? "qa-results"}/browser`,
  reporter: [["list"], ["html", { outputFolder: `${process.env.QA_RESULTS ?? "qa-results"}/html`, open: "never" }]],
  use: {
    baseURL, viewport: { width: 390, height: 844 }, locale: "ko-KR",
    serviceWorkers: "block", screenshot: "only-on-failure", trace: "retain-on-failure",
  },
  webServer: {
    command: "pnpm --filter web dev --host 127.0.0.1 --port 4179 --strictPort",
    url: baseURL,
    timeout: 60000,
  },
});
