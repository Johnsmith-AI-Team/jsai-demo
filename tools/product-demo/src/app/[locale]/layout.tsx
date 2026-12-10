import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "@ai-live/i18n/react";
import { loadMessages, mergeMessages } from "@ai-live/i18n/messages";
import { getLocaleDirection } from "@ai-live/i18n";
import { routing } from "../../i18n/routing";
import { appFontVariables } from "../../config/fonts";
import { Providers } from "../../components/providers";
import { getDemoMessages } from "../../shared/i18n/messages";
import "../../styles/globals.css";
import "../../styles/design.css";
import "../../styles/auth.css";
import "../../styles/workspace.css";
import "../../styles/frame-panels.css";
import "../../styles/interaction-feedback.css";
import "../../styles/voices.css";
import "../../styles/voice-review.css";
import "../../styles/voice-motion.css";
import "../../styles/management.css";
import "../../styles/density.css";
import "../../styles/voice-workspace.css";
import "../../styles/module-one.css";
import "../../styles/customer-directory.css";
import "../../styles/voice-management.css";
import "../../styles/voice-forms.css";
import "../../styles/voice-library.css";
import "../../styles/anchors.css";
import "../../styles/anchor-workspace.css";
import "../../styles/safety.css";
import "../../styles/form-controls.css";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const messages = getDemoMessages(locale);
  return {
    title: messages.demo.webTitle,
    description: messages.demo.mockNotice,
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const common = await loadMessages(locale, ["common"]);
  const messages = mergeMessages(common, getDemoMessages(locale));
  return (
    <html
      lang={locale}
      dir={getLocaleDirection(locale)}
      suppressHydrationWarning
    >
      <body className={`${appFontVariables} design-sample`}>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
