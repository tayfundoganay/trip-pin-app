import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["lib/**/*.test.ts"],
    environment: "node",
    // Tarih biçimleri (toLocaleDateString) saat dilimine bağlı; testler her makinede aynı sonucu versin.
    env: { TZ: "UTC" },
  },
});
