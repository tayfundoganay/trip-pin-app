import { defineConfig, devices } from "@playwright/test";

// Uçtan uca duman testi: statik çıktı (out/) Supabase ayarı olmadan, yerel modda (localStorage) sunulur.
// Önce `npm run build` (NEXT_PUBLIC_SUPABASE_* boş), sonra `npm run e2e`.
const PORT = 4173;
const BASE = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}${BASE}/`,
    locale: "tr-TR",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Yerelde önceden kurulu bir Chromium kullanmak için: PW_CHROMIUM_PATH=/yol/chromium
        launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
      },
    },
  ],
  webServer: {
    command: `node scripts/serve-out.mjs ${PORT}`,
    url: `http://127.0.0.1:${PORT}${BASE}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
