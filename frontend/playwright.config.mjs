import { defineConfig } from "@playwright/test";

export default defineConfig({
    testDir: "./e2e",
    testMatch: "**/*.spec.mjs",
    fullyParallel: false,
    workers: 1,
    retries: 0,
    forbidOnly: Boolean(process.env.CI),
    reporter: "line",
    timeout: 45_000,
    use: {
        baseURL: "http://127.0.0.1:8080",
        browserName: "chromium",
        // No trace, video or screenshot artifacts containing session credentials.
        trace: "off",
        screenshot: "off",
        video: "off",
    },
});
