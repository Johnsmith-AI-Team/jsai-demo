export type DemoApp = "web" | "admin";
export type DemoMaturity = "approved" | "in_review" | "explore";
export type DemoViewState =
  | "normal"
  | "loading"
  | "empty"
  | "error"
  | "forbidden";

export type DemoScenario = {
  id: string;
  app: DemoApp;
  title: string;
  moduleId: string;
  changeId: string;
  prdId: string | null;
  prdVersion: string | null;
  specVersion: string;
  designVersion: string;
  status: DemoMaturity;
  route: string;
  summary: string;
  mockNote: string;
  viewState: DemoViewState;
  personaId: string;
};
