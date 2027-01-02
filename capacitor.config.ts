import type { CapacitorConfig } from "@capacitor/cli";

// Android ve iOS uygulaması: web ile aynı kod (out/) telefonun içine paketlenir.
// appId mağazaya ilk yüklemeden sonra değiştirilemez; uygulamanın adı kesinleşince gözden geçirilmeli.
const config: CapacitorConfig = {
  appId: "com.tayfundoganay.trippin",
  appName: "Trip Pin",
  webDir: "out",
  backgroundColor: "#14213d",
};

export default config;
