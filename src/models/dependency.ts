import type { DependencyKind } from "./enums";

export interface Dependency {
  id: number;
  source_id: string;
  target_id: string;
  kind: DependencyKind;
  created_at: string;
}
