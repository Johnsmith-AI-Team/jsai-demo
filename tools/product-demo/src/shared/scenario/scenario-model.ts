import type { DemoScenario } from "../data/demo-types";

export function scenarioHref(scenario: DemoScenario, locale = "zh-CN") {
  return `/jsai-demo/${locale}${scenario.route}/?scenario=${scenario.id}`;
}
