import type { NextConfig } from "next";

// GitHub Pages için statik çıktı. Depo adı alt yol olarak kullanılır (ör. /trip-pin-app).
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  images: { unoptimized: true },
  trailingSlash: true,
  reactStrictMode: true,
};

export default nextConfig;
