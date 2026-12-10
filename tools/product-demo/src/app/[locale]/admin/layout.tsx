import {consoleMessages} from "../../../shared/i18n/console-copy";
import type { ReactNode } from "react";
import { DemoShell } from "../../../shared/components/demo-shell";

export async function generateMetadata({params}:{params:Promise<{locale:string}>}){return {title:consoleMessages((await params).locale).consoleTitle}}
export default function AdminDemoLayout({ children }: { children: ReactNode }) {
  return <DemoShell app="admin">{children}</DemoShell>;
}
