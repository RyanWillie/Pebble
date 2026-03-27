export interface Event {
  id: number;
  issue_id: string;
  field: string;
  old_value: string | null;
  new_value: string | null;
  timestamp: string;
}
