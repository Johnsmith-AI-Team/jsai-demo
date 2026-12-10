import Image from "next/image";
import { useTranslations } from "@ai-live/i18n/react";
import { brandMarkAsset } from "@ai-live/design-assets";

export const designAsset = (file: string) => `/jsai-demo/design/${file}`;
export function DesignBrand({ icon = false }: { icon?: boolean }) {
  const t = useTranslations("design");
  return (
    <span
      className={`design-brand${icon ? " symbol" : ""}`}
      role="img"
      aria-label={t("brand")}
    >
      <Image
        className="brand-light"
        src={icon ? brandMarkAsset.src : designAsset("brand-light.svg")}
        width={140}
        height={48}
        alt=""
        unoptimized
      />
      <Image
        className="brand-dark"
        src={designAsset("brand-dark.svg")}
        width={140}
        height={48}
        alt=""
        unoptimized
      />
    </span>
  );
}
