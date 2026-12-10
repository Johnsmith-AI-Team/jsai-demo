"use client";
import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Film } from "lucide-react";
import { Button } from "@ai-live/ui";
import {
  DesignLayer,
  dismissLayer,
} from "../../shared/components/design-layer";
import { Action, Confirm, State, Tick, useText } from "./common";
import { ClipPlayback } from "./media-ui";
import { nextPendingClip } from "./rules";
import type { Clip } from "./types";

export function ReviewPlayer({
  initialId,
  clips,
  poster,
  background,
  canReview,
  decide,
  close,
}: {
  initialId: string;
  clips: Clip[];
  poster?: string;
  background: string;
  canReview: boolean;
  decide: (
    id: string,
    reason?: string,
  ) => Promise<{ ok: boolean; next?: string }>;
  close: () => void;
}) {
  const t = useText();
  const [current, setCurrent] = useState(initialId);
  const [autoPlay, setAutoPlay] = useState(false);
  const [continuous, setContinuous] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const index = clips.findIndex((item) => item.id === current);
  const clip = clips[index];
  const editable = canReview && clip?.review === "pending";
  const previous = clips[index - 1];
  const next = clips[index + 1];

  function open(id: string) {
    setAutoPlay(true);
    setRejecting(false);
    setCurrent(id);
  }
  function leave() {
    if (!lock.current) dismissLayer(close);
  }
  async function submit(reason?: string) {
    if (lock.current || !editable) return false;
    lock.current = true;
    setSaving(true);
    try {
      const result = await decide(current, reason);
      if (!result.ok) return false;
      if (result.next) open(result.next);
      else close();
      return true;
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      <DesignLayer
        name="anchor-clip-review"
        title={clip?.name ?? t("unavailable")}
        eyebrow={t("reviewDesk")}
        icon={<Film size={19} />}
        close={leave}
      >
        {clip ? (
          <>
            <div className="an-review-viewer-body scroll-area">
              <div className="an-review-viewer-meta">
                <span role="status" aria-atomic="true">
                  {t("reviewPosition", { n: index + 1, total: clips.length })}
                  <span className="sr-only"> · {clip.name}</span>
                </span>
                <State value={clip.review} />
              </div>
              <ClipPlayback
                clip={clip}
                poster={poster}
                background={background}
                autoPlay={autoPlay}
                suspended={saving || (editable && rejecting)}
                onEnded={() => {
                  if (continuous && next && !lock.current) open(next.id);
                }}
              />
              {clip.reason && <p className="mc-danger">{clip.reason}</p>}
            </div>
            <footer className="an-review-viewer-footer">
              <div className="an-review-transport">
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving || !previous}
                    onClick={() => previous && open(previous.id)}
                  >
                    <ChevronLeft size={15} aria-hidden="true" />
                    {t("previousClip")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving || !next}
                    onClick={() => next && open(next.id)}
                  >
                    {t("playNextClip")}
                    <ChevronRight size={15} aria-hidden="true" />
                  </Button>
                </div>
                {clips.length > 1 && (
                  <Tick
                    label="continuousPlayback"
                    value={continuous}
                    change={setContinuous}
                  />
                )}
              </div>
              {editable && (
                <div
                  className="an-review-decisions"
                  onClickCapture={(event) => {
                    if (event.detail > 1) event.stopPropagation();
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.repeat &&
                      (event.key === "Enter" || event.key === " ")
                    )
                      event.preventDefault();
                  }}
                >
                  <Action
                    label="reject"
                    disabled={saving}
                    onClick={() => setRejecting(true)}
                  />
                  <Action
                    primary
                    disabled={saving}
                    label={
                      nextPendingClip(clips, current)
                        ? "approveNextClip"
                        : "approveLastClip"
                    }
                    onClick={() => void submit()}
                  />
                </div>
              )}
            </footer>
          </>
        ) : (
          <p className="an-empty">{t("unavailable")}</p>
        )}
      </DesignLayer>
      {editable && rejecting && (
        <Confirm
          label="reject"
          needReason
          close={() => setRejecting(false)}
          run={submit}
        >
          <strong>{clip.name}</strong>
          <small>{t("reasonForCustomer")}</small>
        </Confirm>
      )}
    </>
  );
}
