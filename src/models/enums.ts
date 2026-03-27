export type Status = "open" | "in_progress" | "blocked" | "closed" | "deferred";
export type Priority = "critical" | "high" | "medium" | "low" | "none";
export type IssueType = "task" | "bug" | "feature" | "epic";
export type DependencyKind = "blocks" | "related";

export const STATUSES: Status[] = ["open", "in_progress", "blocked", "closed", "deferred"];
export const PRIORITIES: Priority[] = ["critical", "high", "medium", "low", "none"];
export const ISSUE_TYPES: IssueType[] = ["task", "bug", "feature", "epic"];
export const DEPENDENCY_KINDS: DependencyKind[] = ["blocks", "related"];
