"use client";
import { useEffect, useState } from "react";
import { sampleUrl, type Clip } from "./types";

async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("product-demo.voice-recordings", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("clips");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
// Unsubmitted recordings belong to their form. They must not survive cancellation.
const drafts = new WeakMap<Clip, File>();
export function stageRecording(metadata: Clip, file: File): Clip {
  const clip = { ...metadata, key: crypto.randomUUID() };
  drafts.set(clip, file);
  return clip;
}
async function writeFiles(change: (store: IDBObjectStore) => void) {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("clips", "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
      change(tx.objectStore("clips"));
    });
  } finally {
    db.close();
  }
}
export async function forgetRecordings(ids: string[]) {
  if (ids.length)
    await writeFiles((store) => {
      for (const id of new Set(ids)) store.delete(id);
    });
}
// Keep the attachment durable before publishing its ID to other windows.
// Only the fresh, uncommitted file may be removed if the metadata transaction fails.
export async function commitRecording(
  clip: Clip | undefined,
  commit: () => Promise<string | null>,
) {
  if (!clip?.key) return commit();
  const id = clip.key,
    file = drafts.get(clip);
  if (!file) {
    if (!(await readFile(id).catch(() => undefined))) return "retryStorage";
    return commit();
  }
  try {
    await writeFiles((store) => store.add(file, id));
  } catch {
    return "storageError";
  }
  let result: string | null;
  try {
    result = await commit();
  } catch {
    result = "storageError";
  }
  if (result) await forgetRecordings([id]).catch(() => undefined);
  else drafts.delete(clip);
  return result;
}
export async function readFile(id: string): Promise<Blob | undefined> {
  const db = await database();
  try {
    return await new Promise<Blob | undefined>((resolve, reject) => {
      const get = db.transaction("clips").objectStore("clips").get(id);
      get.onsuccess = () => resolve(get.result);
      get.onerror = () => reject(get.error);
    });
  } finally {
    db.close();
  }
}
export function useClipUrl(clip: Clip) {
  const [resolved, setResolved] = useState<{ id: string; url: string } | null>(
    null,
  );
  const file = drafts.get(clip);
  useEffect(() => {
    const id = clip.key;
    if (!id) return;
    let url = "",
      closed = false;
    void (file ? Promise.resolve(file) : readFile(id))
      .then((blob) => {
        if (!closed) {
          url = blob ? URL.createObjectURL(blob) : "";
          setResolved({ id, url });
        }
      })
      .catch(() => {
        if (!closed) setResolved({ id, url: "" });
      });
    return () => {
      closed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [clip.key, file]);
  return clip.sample
    ? sampleUrl(clip.sample)
    : resolved && resolved.id === clip.key
      ? resolved.url
      : clip.key
        ? undefined
        : "";
}
export function durationOf(file: File) {
  return new Promise<number>((resolve, reject) => {
    const audio = new Audio(),
      url = URL.createObjectURL(file);
    const finish = (duration?: number) => {
      clearTimeout(timer);
      audio.onloadedmetadata = audio.onerror = null;
      audio.removeAttribute("src");
      audio.load();
      URL.revokeObjectURL(url);
      if (duration && Number.isFinite(duration)) resolve(duration);
      else reject(new Error("fileLength"));
    };
    const timer = setTimeout(() => finish(), 8000);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish();
    audio.src = url;
  });
}

// 保存实际录音的振幅包络，审核端和上传端用同一份材料。
export async function recordingEnvelope(file: File): Promise<number[]> {
  const bars = 112;
  try {
    const decoder = new OfflineAudioContext(1, 1, 8000);
    const buffer = await decoder.decodeAudioData(await file.arrayBuffer());
    const pcm = buffer.getChannelData(0);
    const rms = Array.from({ length: bars }, (_, i) => {
      const start = Math.floor((i * pcm.length) / bars);
      const end = Math.floor(((i + 1) * pcm.length) / bars);
      let energy = 0;
      for (let offset = start; offset < end; offset++)
        energy += pcm[offset]! ** 2;
      return Math.sqrt(energy / Math.max(1, end - start));
    });
    const peak = Math.max(...rms, 0.001);
    return rms.map((value) => Math.round(8 + 86 * (value / peak) ** 0.65));
  } catch {
    // No decodable audio track. Submission validation rejects a flat envelope.
    return Array<number>(bars).fill(8);
  }
}
