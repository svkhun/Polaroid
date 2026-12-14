import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  reporter: "line",
  timeout: 110000,
  expect: { timeout: 12000 },
  use: {
    baseURL: process.env.BOOTH_TEST_URL || "http://127.0.0.1:3000",
    actionTimeout: 12000,
    trace: "off",
    video: "off",
    screenshot: "off",
    launchOptions: {
      channel: process.env.BOOTH_CHANNEL || undefined,
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
        "--autoplay-policy=no-user-gesture-required",
      ],
    },
  },
});
