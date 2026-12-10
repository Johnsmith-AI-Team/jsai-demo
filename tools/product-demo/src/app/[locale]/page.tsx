import Link from "next/link";
import { getDemoMessages } from "../../shared/i18n/messages";

export default async function LocaleHome({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const messages = getDemoMessages(locale);
  return (
    <main className="grid min-h-screen place-items-center bg-background p-6">
      <div className="w-full max-w-3xl rounded-xl border border-border bg-surface p-8 text-center">
        <h1 className="text-2xl font-semibold">{messages.demo.badge}</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {messages.demo.mockNotice}
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <Link
            className="rounded-lg bg-primary px-5 py-4 text-sm font-medium text-primary-foreground"
            href={`/${locale}/web`}
          >
            {messages.demo.webTitle}
          </Link>
          <Link
            className="rounded-lg border border-border bg-surface px-5 py-4 text-sm font-medium"
            href={`/${locale}/admin`}
          >
            {messages.demo.adminTitle}
          </Link>
        </div>
      </div>
    </main>
  );
}
