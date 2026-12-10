"use client";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bell, ChevronRight } from "lucide-react";
import { useFrame } from "../../shared/components/frame-context";
import { useAccess } from "../../shared/scenario/admin-access-store";
import { workspace } from "./access";
import { editVoices } from "./store";
import { dateTime } from "./common";

export function useNotices() {
  const { selection, profileEmail } = useFrame(),
    s = useAccess();
  const [source, org] = selection?.split(":") ?? [];
  const user =
    source === "member" && org
      ? workspace(s, { source, org, email: profileEmail })
      : undefined;
  const inbox = user
    ? [...s.voices.notices,...s.anchors.notices].sort((a,b)=>b.at-a.at).filter(
        (n) => n.org === org && n.recipients.includes(profileEmail),
      )
    : [];
  return {
    inbox,
    read: s.voices.read[profileEmail] ?? [],
    profileEmail,
    zone: user?.customer.zone,
  };
}
export function VoiceUnread() {
  const { inbox, read } = useNotices(),
    t = useTranslations("voice");
  return inbox.some((n) => !read.includes(n.id)) ? (
    <i className="v-unread" aria-label={t("unread")} />
  ) : null;
}
export function VoiceNotices({ close }: { close: () => void }) {
  const { inbox, read, profileEmail, zone } = useNotices(),
    t = useTranslations("voice"),
    anchor = useTranslations("anchor"),
    locale = useLocale(),
    router = useRouter(),
    q = useSearchParams();
  return (
    <div className="v-inbox">
      {inbox.map((n) => (
        <button
          key={n.id}
          data-unread={!read.includes(n.id)}
          onClick={async () => {
            await editVoices((s) => {
              const ids = s.voices.read[profileEmail] ?? [];
              if (!ids.includes(n.id))
                s.voices.read[profileEmail] = [...ids, n.id];
              return null;
            });
            const params = new URLSearchParams(q.toString());
            params.delete("panel");
            const host="batch" in n;
            params.delete("request");params.delete("anchor");
            params.set(host?"anchor":"request", n.request);
            close();
            router.push("/" + locale + (host?"/web/avatars/?":"/web/voices/?") + params);
          }}
        >
          <Bell size={16} />
          <span>
            <strong>{"batch" in n ? anchor(n.message,{name:n.name,count:"count" in n ? Number(n.count) : 0}) : t(n.message, { name: n.name })}</strong>
            <small>
              {"expired" in n && n.expired
                ? anchor("expired") + " · "
                : "refunded" in n && n.refunded
                  ? anchor("returned") + " · "
                  : ""}
              {dateTime(n.at, locale, zone)} ·{" "}
              {t(read.includes(n.id) ? "read" : "unread")}
            </small>
          </span>
          <ChevronRight size={14} />
        </button>
      ))}
    </div>
  );
}
