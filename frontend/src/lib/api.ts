import type {
  DocumentAttachment,
  DocumentDetail,
  DocumentListResponse,
  DocumentSyncResponse,
  DocumentVersion,
  ShareRole,
  SharesListResponse,
  User,
} from "./types";

export class ApiError extends Error {
  status: number;
  code: string;
  details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: "include",
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const isJson = res.headers.get("content-type")?.includes("application/json");
  const body = isJson ? await res.json() : null;

  if (!res.ok) {
    const err = body?.error;
    throw new ApiError(
      res.status,
      err?.code ?? `HTTP_${res.status}`,
      err?.message ?? "Request failed. Please try again.",
      err?.details
    );
  }

  return body as T;
}

export const api = {
  // Auth
  listUsers: () => request<User[]>("/api/auth/users"),
  getSession: () => request<User | null>("/api/auth/session"),
  register: (payload: { name: string; email: string; password: string; title?: string }) =>
    request<User>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  loginWithPassword: (email: string, password: string) =>
    request<User>("/api/auth/login-password", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  login: (userId: string) =>
    request<User>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ user_id: userId }),
    }),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  // Documents
  listDocuments: () => request<DocumentListResponse>("/api/documents"),
  getDocument: (id: string) => request<DocumentDetail>(`/api/documents/${encodeURIComponent(id)}`),
  syncDocument: (id: string, sinceRevision: number) =>
    request<DocumentSyncResponse>(
      `/api/documents/${encodeURIComponent(id)}/sync?since_revision=${encodeURIComponent(
        String(sinceRevision)
      )}`
    ),
  createDocument: (title = "Untitled Document") =>
    request<DocumentDetail>("/api/documents", {
      method: "POST",
      body: JSON.stringify({ title }),
    }),
  updateDocument: (
    id: string,
    payload: {
      title?: string;
      content_json?: Record<string, unknown>;
      expected_revision: number;
    }
  ) =>
    request<DocumentDetail>(`/api/documents/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteDocument: (id: string) =>
    request<void>(`/api/documents/${encodeURIComponent(id)}`, { method: "DELETE" }),
  importDocument: (file: File, title?: string) => {
    const form = new FormData();
    form.append("file", file);
    if (title && title.trim()) {
      form.append("title", title.trim());
    }
    return request<DocumentDetail>("/api/documents/import", {
      method: "POST",
      body: form,
    });
  },

  // Versions
  listVersions: (documentId: string) =>
    request<DocumentVersion[]>(`/api/documents/${encodeURIComponent(documentId)}/versions`),
  restoreVersion: (documentId: string, versionId: string) =>
    request<DocumentDetail>(
      `/api/documents/${encodeURIComponent(documentId)}/versions/${encodeURIComponent(
        versionId
      )}/restore`,
      { method: "POST" }
    ),

  // Attachments
  listAttachments: (documentId: string) =>
    request<DocumentAttachment[]>(
      `/api/documents/${encodeURIComponent(documentId)}/attachments`
    ),
  uploadAttachment: (documentId: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<DocumentAttachment>(
      `/api/documents/${encodeURIComponent(documentId)}/attachments`,
      { method: "POST", body: form }
    );
  },
  getAttachmentDownloadUrl: (documentId: string, attachmentId: string) =>
    `/api/documents/${encodeURIComponent(documentId)}/attachments/${encodeURIComponent(
      attachmentId
    )}/download`,
  deleteAttachment: (documentId: string, attachmentId: string) =>
    request<void>(
      `/api/documents/${encodeURIComponent(documentId)}/attachments/${encodeURIComponent(
        attachmentId
      )}`,
      { method: "DELETE" }
    ),

  // Sharing
  listShares: (documentId: string) =>
    request<SharesListResponse>(`/api/documents/${encodeURIComponent(documentId)}/shares`),
  addShare: (documentId: string, target: { userId?: string; email?: string }, role: ShareRole) =>
    request<SharesListResponse>(`/api/documents/${encodeURIComponent(documentId)}/shares`, {
      method: "POST",
      body: JSON.stringify({
        ...(target.userId ? { user_id: target.userId } : {}),
        ...(target.email ? { email: target.email } : {}),
        role,
      }),
    }),
  updateShareRole: (documentId: string, userId: string, role: ShareRole) =>
    request<SharesListResponse>(
      `/api/documents/${encodeURIComponent(documentId)}/shares/${encodeURIComponent(userId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ role }),
      }
    ),
  revokeShare: (documentId: string, userId: string) =>
    request<SharesListResponse>(
      `/api/documents/${encodeURIComponent(documentId)}/shares/${encodeURIComponent(userId)}`,
      {
        method: "DELETE",
      }
    ),
};
