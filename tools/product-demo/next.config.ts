import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  output: "export",
  basePath: "/jsai-demo",
  trailingSlash: true,
  images: { unoptimized: true },
  outputFileTracingRoot: path.resolve(process.cwd(), "../.."),
  transpilePackages: ["@ai-live/design-assets", "@ai-live/i18n", "@ai-live/ui"],
};

export default withNextIntl(nextConfig);
