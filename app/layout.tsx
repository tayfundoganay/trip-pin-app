import type { Metadata, Viewport } from "next";
import ErrorBoundary, { GlobalErrorListener } from "@/components/ErrorBoundary";
import PwaRegister from "@/components/PwaRegister";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
// Paylaşım önizlemesi (WhatsApp, Telegram, X…) resim adresini tam URL olarak ister.
// Yayında GitHub Actions bu değişkeni sitenin adresiyle doldurur.
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

const title = "Trip Pin · Gezdiğin yerleri işaretle, rotanı planla";
const description =
  "Gezdiğin yerleri haritada işaretle, seyahat günlüğünü tut, rotanı ve bütçeni planla, coğrafya oyunlarında yarış.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl.endsWith("/") ? siteUrl : `${siteUrl}/`),
  title,
  description,
  applicationName: "Trip Pin",
  manifest: `${basePath}/manifest.webmanifest`,
  icons: {
    icon: [{ url: `${basePath}/icons/favicon-64.png`, sizes: "64x64", type: "image/png" }],
    apple: [{ url: `${basePath}/icons/apple-touch-icon.png`, sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "Trip Pin", statusBarStyle: "black-translucent" },
  openGraph: {
    type: "website",
    siteName: "Trip Pin",
    locale: "tr_TR",
    title,
    description,
    url: "./",
    images: [{ url: "og-image.jpg", width: 1200, height: 630, alt: "Trip Pin: haritada pinler ve seyahat rotası" }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["og-image.jpg"] },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // iPhone'da çentik/durum çubuğu payı (env(safe-area-inset-*)) ve Android'de klavye açılınca sayfanın küçülmesi
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#14213d",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <GlobalErrorListener />
        <ErrorBoundary>{children}</ErrorBoundary>
        <PwaRegister />
      </body>
    </html>
  );
}
