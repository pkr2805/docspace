export type ShareRole = "viewer" | "editor";
export type AccessRole = "owner" | "editor" | "viewer";

export interface User {
  id: string;
  name: string;
  email: string;
  title: string;
  avatar_color: string;
  is_demo: boolean;
}

export interface ShareRecord {
  user: User;
  role: ShareRole;
  created_at: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  snippet: string;
  word_count: number;
  revision: number;
  access_role: AccessRole;
  owner: User;
  collaborators: ShareRecord[];
  attachment_count: number;
  updated_at: string;
  created_at: string;
}

export interface DocumentListResponse {
  owned: DocumentSummary[];
  shared: DocumentSummary[];
}

export interface DocumentDetail {
  id: string;
  title: string;
  content_json: Record<string, unknown>;
  plain_text: string;
  word_count: number;
  revision: number;
  access_role: AccessRole;
  owner: User;
  last_edited_by_user: User | null;
  collaborators: ShareRecord[];
  attachment_count: number;
  version_count: number;
  updated_at: string;
  created_at: string;
}

export interface SharesListResponse {
  owner: User;
  shares: ShareRecord[];
}

export interface DocumentVersion {
  id: string;
  revision: number;
  title: string;
  snippet: string;
  word_count: number;
  author: User | null;
  created_at: string;
}

export interface DocumentAttachment {
  id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  uploaded_by_user: User | null;
  created_at: string;
}

export interface DocumentSyncResponse {
  changed: boolean;
  revision: number;
  access_role: AccessRole;
  updated_at: string;
  document: DocumentDetail | null;
}
