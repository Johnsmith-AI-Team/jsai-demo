import type {
  Gender,
  Localized,
  Operator,
  Option,
  Notice,
} from "../voices/types";
export type Limits = {
  upload: number;
  train: number;
  fileGB: number;
  totalGB: number;
  mainSeconds: number;
};
export type Config = {
  gender: Gender | "";
  mode: "scene" | "green" | "mask";
  green: {
    retain: number;
    blur: number;
    balance: number;
    spill: number;
    color: string;
  };
  main: string;
  faceFeatureId: string;
  multiFace: boolean;
  photo?: { name: string; bytes: number; image?: string };
  commonLip: boolean;
  asr: boolean;
  language: string;
};
export type Clip = {
  id: string;
  file: string;
  name: string;
  note: string;
  seconds: number;
  bytes: number;
  start?: number;
  end?: number;
  width: number;
  height: number;
  review: "pending" | "approved" | "rejected";
  status: "draft" | "training" | "ready" | "offline" | "failed";
  reason: string;
  mask?: string;
  model: string;
  products: string[];
  asr: "none" | "extracting" | "done" | "error";
  asrRetry?: boolean;
  asrDue?: number;
  transcript?: string;
};
export type Job = {
  id: string;
  clips: string[];
  inputs: string[];
  status: "queued" | "training" | "succeeded" | "failed";
  attempts: number;
  updated: number;
  error?: string;
};
export type Fault = "normal" | "timeout" | "asrError" | "fatal";
export type BatchStatus =
  | "pending_review"
  | "ready_to_train"
  | "queued"
  | "training"
  | "needs_ops_attention"
  | "succeeded"
  | "rejected"
  | "failed"
  | "canceled"
  | "withdrawn";
export type Batch = {
  id: string;
  initial: boolean;
  clips: string[];
  author: Operator;
  at: number;
  updated: number;
  status: BatchStatus;
  consentAt: number;
  config: Config;
  slot: "held" | "returned" | "expired" | "settled" | "none";
  jobs: Job[];
  fault: Fault;
  due?: number;
  reason: string;
  snapshot?: Clip[];
};
export type Base = {
  id: string;
  clips: Clip[];
  common: string;
  config: Config;
  live: number;
  liveClips?: string[];
  planned: number;
  updated: number;
};
export type Clone = Base & {
  org: string;
  poster?: string;
  name: string;
  note: string;
  pinned: boolean;
  disabled: boolean;
  blocked: boolean;
  blockReason: string;
  paid: boolean;
  uploadLease?: { id: string; until: number };
  batches: Batch[];
};
export type FramingMeta = {
  framingType?: "full_body" | "half_body" | "closeup";
  personBbox?: { x: number; y: number; w: number; h: number };
};
export type PublicMeta = {
  name: Localized;
  description: Localized;
  internalNote?: string;
  framingMeta?: FramingMeta;
  regions: string[];
  styles: string[];
  categories: string[];
  orientation: "portrait" | "landscape";
  voice: string;
  cover: string;
  poster?: string;
  preview: string;
  limited: boolean;
  customers: string[];
  groups: string[];
  weight: number;
};
export type PublicAnchor = Base &
  PublicMeta & {
    multi: boolean;
    method: "model" | "video";
    ready: "pending" | "training" | "ready" | "failed";
    publish: "unpublished" | "published" | "offline";
    ever: boolean;
    jobs: Job[];
    due?: number;
    fault: Fault;
  };
export type Studio = {
  anchor: string;
  voice: string;
  map: Record<string, string>;
  excludedProducts?: string[];
  script: string;
  background: boolean;
};
export type AnchorData = {
  alerts: {
    id: string;
    anchor: string;
    name: string;
    org: string;
    agency: string;
    batch: string;
    initial: boolean;
    status: string;
    count: number;
    author: string;
    at: number;
    failures: number;
    error: string;
    slot: Batch["slot"];
  }[];
  public: PublicAnchor[];
  clones: Clone[];
  styles: Option[];
  categories: Option[];
  limits: Limits;
  overrides: Record<string, Limits>;
  favorites: Record<string, string[]>;
  studios: Record<string, Studio>;
  publicMaps: Record<string, Record<string, Record<string, string>>>;
  notices: (Notice & {
    batch: string;
    count: number;
    refunded: boolean;
    expired?: boolean;
  })[];
};
export type Media = Pick<
  Clip,
  "id" | "file" | "seconds" | "bytes" | "width" | "height"
>;
