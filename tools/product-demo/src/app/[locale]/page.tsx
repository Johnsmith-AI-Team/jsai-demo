import { brandMarkAsset } from "@ai-live/design-assets";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Clapperboard,
  LayoutDashboard,
  Languages,
} from "lucide-react";
import { designAsset } from "../../shared/components/design-brand";
import { getDemoMessages } from "../../shared/i18n/messages";
import "../../styles/demo-portal.css";

export default async function LocaleHome({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const { anchor: t, demo } = getDemoMessages(locale);
  return (
    <main className="demo-portal">
      <header className="portal-nav">
        <div className="portal-brand">
          <span className="design-brand symbol" aria-hidden="true">
            <Image
              src={brandMarkAsset}
              width={82}
              height={28}
              alt=""
              unoptimized
            />
          </span>
          AI Live
        </div>
        <nav aria-label={t.portalLanguage}>
          <Languages size={16} aria-hidden="true" />
          {Object.entries({
            "zh-CN": "简体中文",
            "en-US": "English",
            "ja-JP": "日本語",
          }).map(([code, name]) => (
            <Link
              key={code}
              href={`/${code}/`}
              hrefLang={code}
              lang={code}
              aria-current={locale === code ? "page" : undefined}
            >
              {name}
            </Link>
          ))}
        </nav>
      </header>
      <div className="portal-main">
        <section className="portal-intro">
          <div className="portal-lead">
            <small>{demo.badge}</small>
            <h1>{t.portalTitle}</h1>
            <p>{t.portalIntro}</p>
          </div>
          <div className="portal-portraits" aria-hidden="true">
            {["anchors/jade.jpg", "host.jpg", "anchors/niran.jpg"].map(
              (file) => (
                <div
                  key={file}
                  style={{ backgroundImage: `url("${designAsset(file)}")` }}
                />
              ),
            )}
          </div>
        </section>
        <div className="portal-roles">
          {[
            {
              area: "web",
              title: t.portalWeb,
              description: t.portalWebHint,
              shortcut: t.library,
              path: "web/avatars",
              Icon: Clapperboard,
            },
            {
              area: "admin",
              title: t.portalAdmin,
              description: t.portalAdminHint,
              shortcut: t.reviewDesk,
              path: "admin/cloneReview",
              Icon: LayoutDashboard,
            },
          ].map(({ area, title, description, shortcut, path, Icon }) => (
            <section className="portal-role" key={area}>
              <Link className="portal-destination" href={`/${locale}/${area}`}>
                <span className="portal-role-icon">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <div>
                  <h2>{title}</h2>
                  <p>{description}</p>
                </div>
                <ArrowRight
                  className="portal-arrow"
                  size={21}
                  aria-hidden="true"
                />
              </Link>
              <Link className="portal-shortcut" href={`/${locale}/${path}`}>
                {shortcut}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </section>
          ))}
        </div>
        <p className="portal-local">{t.portalData}</p>
      </div>
    </main>
  );
}
