import { defineRouting } from "next-intl/routing";
import { SUPPORTED_LOCALES } from "@ai-live/i18n";

export const routing = defineRouting({
  locales: SUPPORTED_LOCALES,
  defaultLocale: "zh-CN",
});
