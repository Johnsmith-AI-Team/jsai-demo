"use client";
import Image from "next/image";
import { useState } from "react";
import { useTranslations } from "@ai-live/i18n/react";
import {
  CirclePause,
  GalleryHorizontalEnd,
  Package,
  PictureInPicture2,
  RotateCcw,
  SkipForward,
  StepBack,
  Video,
} from "lucide-react";
import { designAsset } from "../../shared/components/design-brand";
import type { CustomerAccount } from "../../shared/scenario/admin-access-model";

const strategies = [
  ["resumeProduct", StepBack],
  ["nextProduct", SkipForward],
  ["defaultScene", PictureInPicture2],
] as const;

function Scene({
  product,
  title,
  label,
  scene = false,
}: {
  product?: CustomerAccount["products"][number];
  title: string;
  label: string;
  scene?: boolean;
}) {
  const Icon = scene ? GalleryHorizontalEnd : Package;
  return (
    <div className="mc-scene">
      <span>{title}</span>
      <div className="mc-scene-frame" data-generic={scene}>
        {product?.image ? (
          <Image
            src={designAsset(product.image)}
            alt=""
            width={66}
            height={66}
          />
        ) : (
          <Icon aria-hidden size={36} strokeWidth={1.4} />
        )}
      </div>
      <strong>{label}</strong>
      {product && <small title={product.name}>{product.name}</small>}
    </div>
  );
}

export function RecoveryPreview({
  customer,
  strategy,
  change,
}: {
  customer: CustomerAccount;
  strategy: string;
  change: (v: string) => void;
}) {
  const m = useTranslations("management");
  const [play, replay] = useState(0);
  const next = strategy === "nextProduct",
    generic = strategy === "defaultScene";
  return (
    <div className="mc-recovery">
      <fieldset className="mc-strategies">
        <legend>{m("strategy")}</legend>
        {strategies.map(([key, Icon]) => (
          <label key={key}>
            <Icon size={17} aria-hidden />
            <span>{m(key)}</span>
            <input
              name="strategy"
              type="radio"
              value={key}
              checked={strategy === key}
              onChange={() => change(key)}
            />
          </label>
        ))}
      </fieldset>
      <section className="mc-playback" aria-label={m("strategyExample")}>
        <div className="mc-playback-head">
          <span>
            <Video size={16} />
            {m("strategyExample")}
          </span>
          <button
            type="button"
            onClick={() => replay((n) => n + 1)}
            aria-label={m("previewReplay")}
            title={m("previewReplay")}
          >
            <RotateCcw size={15} />
          </button>
        </div>
        <div key={strategy + play} className="mc-stream-track">
          <Scene
            title={m("segmentBefore")}
            product={customer.products[0]}
            label={m("productA")}
          />
          <div className="mc-interrupt">
            <div aria-hidden="true">
              <i />
              <CirclePause size={22} />
              <i />
            </div>
            <small>{m("pausedSegment")}</small>
          </div>
          <Scene
            title={m("segmentAfter")}
            scene={generic}
            product={generic ? undefined : customer.products[next ? 1 : 0]}
            label={m(generic ? "generalView" : next ? "productB" : "productA")}
          />
        </div>
      </section>
    </div>
  );
}
