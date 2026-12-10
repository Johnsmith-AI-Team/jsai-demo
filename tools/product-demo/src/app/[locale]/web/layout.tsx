import type { ReactNode } from "react";
import { DemoShell } from "../../../shared/components/demo-shell";

export default function WebDemoLayout({ children }: { children: ReactNode }) {
  return <DemoShell app="web">{children}</DemoShell>;
}
