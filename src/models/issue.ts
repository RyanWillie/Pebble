import type { IssueType, Priority, Status } from "./enums";

export interface Issue {
  id: string;
  parent_id: string | null;
  project_id: string | null;
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  type: IssueType;
  assignee: string | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
}

export interface IssueCreateInput {
  title: string;
  description?: string;
  priority?: Priority;
  type?: IssueType;
  assignee?: string;
  parentId?: string;
  labels?: string[];
  projectId?: string;
}

export interface IssueUpdateInput {
  title?: string;
  description?: string;
  status?: Status;
  priority?: Priority;
  type?: IssueType;
  assignee?: string | null;
}

export interface IssueListFilter {
  status?: Status;
  priority?: Priority;
  type?: IssueType;
  assignee?: string;
  label?: string;
  parentId?: string;
  limit?: number;
  all?: boolean;
  projectId?: string | null;
}
