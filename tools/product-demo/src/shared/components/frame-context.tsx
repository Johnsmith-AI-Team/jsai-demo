"use client";
import { createContext, useContext } from "react";
import type { DemoWorkspace } from "../data/workspace-directory";
const webMainPages = [
  "overview",
  "content",
  "schedule",
  "analytics",
] as const;
const webResourcePages = [
  "assets",
  "brands",
  "channels",
] as const;
export const webNavigation = {
  main: webMainPages,
  resources: webResourcePages,
} as const;
export const webPages = [
  ...webMainPages,
  ...webResourcePages,
  "ai",
  "live",
  "automation",
] as const;
export const samplePages = [
  "adminHome",
  "customerList",
  "sessions",
  "reports",
  "turnover",
  "regions",
] as const;
export const adminPages = [
  ...samplePages,
  "publicVoices","publicAnchors","cloneReview","templates","words","comments","bans","liveOps","systemMenu",
  "diagnostics",
  "adminLogin",
] as const;
export type Prefs = { lang: string; theme: string; zone: string };
export const zones = ["UTC", "Shanghai", "Tokyo", "Singapore"];
export const stored = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
export const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};
let activeSession: { account: string; workspace: string | null } | null = null;
export const demoAccount = () => {
  try {
    return sessionStorage.getItem("demo.web.account") || activeSession?.account || "mei@example.com";
  } catch {
    return activeSession?.account ?? "mei@example.com";
  }
};
// 模拟登录结果可授予自有工作区。上次选中的工作区只是一项本地偏好。
export function sessionWorkspace(account: string): string | null {
  if (activeSession?.account === account) return activeSession.workspace;
  try {
    return sessionStorage.getItem("demo.web.account") === account
      ? sessionStorage.getItem("demo.web.granted-workspace") : null;
  } catch { return null; }
}
let signedOutInMemory = false;
export function demoSignedOut() {
  try { return sessionStorage.getItem("demo.web.signed-out") === "1" || signedOutInMemory; }
  catch { return signedOutInMemory; }
}
export function startDemoSession(account: string, workspace: string | null) {
  signedOutInMemory = false;
  activeSession = { account, workspace };
  try {
    sessionStorage.removeItem("demo.web.signed-out");
    sessionStorage.setItem("demo.web.account", account);
    if (workspace) sessionStorage.setItem("demo.web.granted-workspace", workspace);
    else sessionStorage.removeItem("demo.web.granted-workspace");
  } catch { /* 本次访问仍可继续。 */ }
  window.dispatchEvent(new Event("demo-session"));
}
export function clearDemoSession() {
  signedOutInMemory = true;
  activeSession = null;
  try {
    sessionStorage.removeItem("demo.web.account");
    sessionStorage.removeItem("demo.web.granted-workspace");
    sessionStorage.setItem("demo.web.signed-out", "1");
  } catch {
    // 浏览器禁用存储时，本次访问没有可清理的账号。
  }
  window.dispatchEvent(new Event("demo-session"));
}
export const FrameContext = createContext<{
  app: "web" | "admin";
  view: string;
  sample: boolean;
  canOpenSample: boolean;
  space: string;
  managed?:boolean;
  selection?:string;
  workspaces: DemoWorkspace[];
  profileName: string;
  profileEmail: string;
  orgLabel: string;
  prefs: Prefs;
  open: (id: string) => void;
  go: (id: string, query?: {org?:string; customer?:string; ruleId?:string; tab?:string}) => void;
  setSample: (on: boolean) => void;
  setSpace: (s: string) => void;
  save: (p: Prefs) => boolean;
  caseId: string;
} | null>(null);
export function useFrame() {
  const f = useContext(FrameContext);
  if (!f) throw new Error("Missing workspace frame");
  return f;
}
