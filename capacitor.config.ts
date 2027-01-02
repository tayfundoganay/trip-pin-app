import type { CapacitorConfig } from "@capacitor/cli";

// Android ve iOS uygulaması: web ile aynı kod (out/) telefonun içine paketlenir.
// appId mağazaya ilk yüklemeden sonra değiştirilemez; uygulamanın adı kesinleşince gözden geçirilmeli.
const config: CapacitorConfig = {
  appId: "com.tayfundoganay.trippin",
  appName: "Trip Pin",
  webDir: "out",
  backgroundColor: "#14213d",
  plugins: {
    // Üst çubuk ve giriş ekranı hep koyu: saat ve simgeler açık renk olsun. Alt çubuk temaya göre lib/native.ts'te ayarlanır.
    SystemBars: { style: "DARK", initialViewportFitValueHint: "cover" },
  },
};

export default config;
