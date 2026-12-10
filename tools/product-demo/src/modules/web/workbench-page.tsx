"use client";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "@ai-live/i18n/react";
import { Button } from "@ai-live/ui";
import { designAsset } from "../../shared/components/design-brand";
import { DesignChart } from "../../shared/components/design-chart";
import { useFrame } from "../../shared/components/frame-context";
import { PageState } from "../../shared/components/ui";
import { useScenario } from "../../shared/scenario/scenario-context";

const bars = [
  14, 23, 19, 32, 26, 40, 49, 36, 64, 56, 78, 88, 72, 81, 90, 70, 84, 94,
];
export function WorkbenchPage() {
  const t = useTranslations("design"),
    r = useTranslations(),
    q = useSearchParams(),
    { view, go, prefs, space, open } = useFrame(),
    { viewState } = useScenario();
  if (viewState !== "normal") return <PageState state={viewState} layout="overview" />;
  if (view !== "overview" || q.has("welcome") || space !== "Aurora Beauty")
    return (
      <div className="planned-page">
        <small>{t("spaceOverview")}</small>
        <h1>{view === "overview" ? space : t(view)}</h1>
        {view === "overview" && space !== "品牌内容组" && (
          <p>{t("welcomeSpace")}</p>
        )}
        <hr />
        {view === "overview" ? (
          <>
            <h2>{t(space === "品牌内容组" ? "noTrade" : "recent")}</h2>
            <p>{t(space === "品牌内容组" ? "noTradeNote" : "noRecent")}</p>
            {space === "品牌内容组" && (
              <Button variant="outline" onClick={() => open("swap")}>
                {t("swap")}
              </Button>
            )}
          </>
        ) : (
          <>
            <h2>{t("soonTitle")}</h2>
            <p>{t("unopenedNote")}</p>
            <Button variant="outline" onClick={() => go("previous")}>
              {t("back")}
            </Button>
          </>
        )}
      </div>
    );
  return (
    <div className="web-canvas" data-design-node="2601:1304">
      <div className="page-heading">
        <div>
          <h1>{t("hello")}</h1>
          <p className="desktop-only">{t("dateCaption")}</p>
          <p className="mobile-only">{t("shortDate")}</p>
        </div>
        <Button onClick={() => go("schedule")}>
          {r("actions.createLive")}
        </Button>
      </div>
      <div className="web-metrics">
        {(
          [
            ["sales", "$24,580", "marketFour", "↑ 18.6%", "yesterday"],
            ["liveNow", "3", "twoLater", t("liveBadge"), "marketThree"],
            ["audience", "1,284", "allChannels", "↑ 8.2%", "hour"],
          ] as const
        ).map(([label, value, note, badge, detail]) => (
          <section className="design-card metric" key={label}>
            <h2>{t(label)}</h2>
            <strong>{value}</strong>
            <p>{t(note)}</p>
            <div>
              <em>{badge}</em>
              <small>{t(detail)}</small>
            </div>
          </section>
        ))}
      </div>
      <div className="web-mid">
        <section className="design-card live-summary">
          <div className="card-title">
            <h2>{t("currentLive")}</h2>
            <span className="live-pill">● {t("threeLive")}</span>
          </div>
          <div className="session-preview">
            <Image
              src={designAsset("host.jpg")}
              width={104}
              height={162}
              alt={t("showTitle")}
            />
            <div>
              <b>{t("showTitle")}</b>
              <small>{t("channelName")}</small>
              <small>{t("sessionStats")}</small>
              <Button onClick={() => go("live")}>{t("enterLive")}</Button>
            </div>
          </div>
          <button className="muted-link" onClick={() => go("live")}>
            {t("moreLive")}
          </button>
        </section>
        <section className="design-card trend-card">
          <div className="card-title">
            <h2>{t("trend")}</h2>
            <button className="muted-link" onClick={() => go("analytics")}>
              {t("today")} ﹀
            </button>
          </div>
          <DesignChart
            heights={bars}
            labels={["00:00", "06:00", "12:00", "18:00", "23:59"]}
            name={t("trend")}
          />
          <small className="green-note">{t("growth")}</small>
        </section>
      </div>
      <div className="web-lower">
        <section className="design-card upcoming">
          <div className="card-title">
            <h2>{t("upcoming")}</h2>
            <button className="muted-link" onClick={() => go("schedule")}>
              {t("seeSchedule")}
            </button>
          </div>
          {(
            [
              ["tokyoShow", "japanMarket", "20:00 JST"],
              ["giftShow", "usMarket", "19:00 EST"],
            ] as const
          ).map(([show, market, time]) => (
            <div className="show-row" key={show}>
              <div>
                <b>{t(show)}</b>
                <small>{t(market)}</small>
              </div>
              <em>{t("ready")}</em>
              <b>{time}</b>
            </div>
          ))}
        </section>
        <section className="design-card insight">
          <small>{t("insights")}</small>
          <h2>{t("insightTitle")}</h2>
          <p>{t("insightNote")}</p>
          <Button onClick={() => go("ai")}>{t("createAI")}</Button>
        </section>
      </div>
      <footer className="data-footer">
        <span>{t("healthy")}</span>
        <span>
          {t("zone")}：{t(prefs.zone)}
        </span>
      </footer>
    </div>
  );
}

export function LiveWorkspace() {
  const t = useTranslations("design"),
    { go, space } = useFrame(),
    { viewState } = useScenario();
  if (viewState !== "normal") return <PageState state={viewState} layout="live" />;
  if (space !== "Aurora Beauty")
    return (
      <div className="planned-page">
        <small>{space}</small>
        <h1>{t("live")}</h1>
        <h2>{t("noSessions")}</h2>
        <Button variant="outline" onClick={() => go("overview")}>
          {t("overview")}
        </Button>
      </div>
    );
  return (
    <div className="web-canvas studio-canvas" data-design-node="2601:1558">
      <div className="page-heading">
        <div>
          <h1>{t("showTitle")}</h1>
          <p className="desktop-only">{t("liveSub")}</p>
          <p className="mobile-only">{t("liveMobileSub")}</p>
        </div>
        <div className="studio-controls">
          <span className="live-pill">● {t("liveBadge")}</span>
          <Button variant="outline" onClick={() => go("schedule")}>
            {t("endLive")}
          </Button>
        </div>
      </div>
      <section className="design-card studio-metrics">
        {(
          [
            ["$8,460", "revenue"],
            ["642", "viewers"],
            ["128", "orders"],
            ["01:24:18", "duration"],
          ] as const
        ).map(([v, k]) => (
          <div key={k}>
            <strong>{v}</strong>
            <small>{t(k)}</small>
          </div>
        ))}
      </section>
      <div className="studio-layout">
        <section className="design-card studio-video">
          <small>{t("preview")}</small>
          <Image
            src={designAsset("host.jpg")}
            width={274}
            height={410}
            alt={t("showTitle")}
          />
          <div>
            <em>{t("signal")}</em> <small>{t("quality")}</small>
          </div>
        </section>
        <section className="design-card studio-products">
          <h2>{t("products")}</h2>
          <small>{t("threeItems")}</small>
          {(
            [
              ["serum", "$29.00"],
              ["cream", "$34.00"],
              ["sun", "$24.00"],
            ] as const
          ).map(([v, price], i) => (
            <div className="product-row" key={v}>
              <Image
                src={designAsset(v + ".jpg")}
                width={50}
                height={58}
                alt={t(v)}
              />
              <div>
                <b>{t(v)}</b>
                <small>
                  {price} · {t("stock")}
                </small>
              </div>
              {i === 0 ? (
                <strong>{t("pinned")}</strong>
              ) : (
                <Button variant="outline" onClick={() => go("schedule")}>
                  {t("pin")}
                </Button>
              )}
            </div>
          ))}
        </section>
        <section className="design-card studio-script">
          <div className="card-title">
            <b>{t("nowReading")}</b>
            <Button variant="outline" onClick={() => go("schedule")}>
              {t("editScript")}
            </Button>
          </div>
          <p>{t("scriptText")}</p>
          <small>{t("voice")}</small>
        </section>
      </div>
      <section className="design-card studio-activity">
        <div>
          <h2>{t("activity")}</h2>
          <p>14:32 · {t("pinEvent", { product: t("serum") })}</p>
          <p>14:28 · {t("hostEvent")}</p>
        </div>
        <div>
          <b>{t("promptAI")}</b>
          <Button onClick={() => go("ai")}>{t("askAI")}</Button>
        </div>
      </section>
      <footer className="data-footer">
        <span>{t("localTime")}</span>
        <span>{t("channels")}：Aurora Beauty</span>
      </footer>
    </div>
  );
}
