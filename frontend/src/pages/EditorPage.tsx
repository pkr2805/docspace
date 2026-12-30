import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Placeholder from "@tiptap/extension-placeholder";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import TextAlign from "@tiptap/extension-text-align";
import Underline from "@tiptap/extension-underline";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ParagraphIndent, StyledBulletList, StyledOrderedList } from "@/lib/list-extensions";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CloudOff,
  History,
  Loader2,
  Lock,
  Paperclip,
  Pencil,
  Radio,
  RefreshCw,
  Share2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AccountSwitcher } from "@/components/AccountSwitcher";
import { AttachmentsModal } from "@/components/AttachmentsModal";
import { EditorToolbar } from "@/components/EditorToolbar";
import { ShareModal } from "@/components/ShareModal";
import { VersionsModal } from "@/components/VersionsModal";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import { useScrollElevation, useScrollProgressHairline } from "@/lib/motion";
import type { DocumentDetail, ShareRecord } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

type SaveState = "saved" | "dirty" | "saving" | "conflict" | "error";

export function EditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [title, setTitle] = useState("");
  const [wordCount, setWordCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [liveMode, setLiveMode] = useState<"ws" | "poll">("poll");

  const expectedRevisionRef = useRef<number>(1);
  const pendingTimerRef = useRef<number | null>(null);
  const isDirtyRef = useRef(false);
  const isHydratingRef = useRef(false);
  const latestTitleRef = useRef("");
  const canEditRef = useRef(false);

  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const stickyHeaderRef = useRef<HTMLElement | null>(null);

  useScrollProgressHairline(progressBarRef);
  useScrollElevation(stickyHeaderRef, "shadow-sm");

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        bulletList: false,
        orderedList: false,
      }),
      StyledBulletList,
      StyledOrderedList,
      ParagraphIndent,
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Underline,
      Placeholder.configure({
        placeholder: "Start writing your document…",
      }),
    ],
    editable: false,
    content: { type: "doc", content: [{ type: "paragraph" }] },
    onUpdate: ({ editor: ed }) => {
      const text = ed.getText().trim();
      setWordCount(text ? text.split(/\s+/).filter(Boolean).length : 0);
      if (isHydratingRef.current || !canEditRef.current) return;
      isDirtyRef.current = true;
      setSaveState("dirty");
      scheduleAutosave();
    },
  });

  const applyDocumentSnapshot = useCallback(
    (fetched: DocumentDetail) => {
      setDoc(fetched);
      setTitle(fetched.title);
      latestTitleRef.current = fetched.title;
      setWordCount(fetched.word_count);
      setLastSavedAt(fetched.updated_at);
      expectedRevisionRef.current = fetched.revision;
      const editable = fetched.access_role === "owner" || fetched.access_role === "editor";
      canEditRef.current = editable;
      isDirtyRef.current = false;
      setSaveState("saved");

      if (editor) {
        isHydratingRef.current = true;
        editor.commands.setContent(fetched.content_json, false);
        editor.setEditable(editable);
        isHydratingRef.current = false;
      }
    },
    [editor]
  );

  const performSave = useCallback(
    async (explicitTitle?: string) => {
      if (!id || !editor || !canEditRef.current) return;
      const nextTitle = (explicitTitle ?? latestTitleRef.current).trim();
      if (!nextTitle) {
        toast.error("Document title cannot be empty.");
        setSaveState("error");
        return;
      }

      if (pendingTimerRef.current) {
        window.clearTimeout(pendingTimerRef.current);
        pendingTimerRef.current = null;
      }

      setSaveState("saving");
      try {
        const updated = await api.updateDocument(id, {
          title: nextTitle,
          content_json: editor.getJSON() as Record<string, unknown>,
          expected_revision: expectedRevisionRef.current,
        });
        expectedRevisionRef.current = updated.revision;
        setDoc(updated);
        setWordCount(updated.word_count);
        setLastSavedAt(updated.updated_at);
        isDirtyRef.current = false;
        setSaveState("saved");
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          setSaveState("conflict");
          toast.error("Another update was saved first. Reload to review the latest version.");
        } else if (err instanceof ApiError && err.status === 403) {
          canEditRef.current = false;
          editor.setEditable(false);
          setSaveState("error");
          toast.error("You no longer have edit access to this document.");
        } else {
          setSaveState("error");
          toast.error(err instanceof Error ? err.message : "Failed to save changes.");
        }
      }
    },
    [id, editor]
  );

  const scheduleAutosave = useCallback(() => {
    if (pendingTimerRef.current) {
      window.clearTimeout(pendingTimerRef.current);
    }
    pendingTimerRef.current = window.setTimeout(() => {
      void performSave();
    }, 750);
  }, [performSave]);

  const loadDocument = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    if (pendingTimerRef.current) {
      window.clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
    try {
      const fetched = await api.getDocument(id);
      applyDocumentSnapshot(fetched);
    } catch (err) {
      setDoc(null);
      if (err instanceof ApiError) {
        if (err.status === 401) {
          navigate("/login");
          return;
        }
        setLoadError({ status: err.status, message: err.message });
      } else {
        setLoadError({ status: 500, message: "Could not load this document." });
      }
    } finally {
      setLoading(false);
    }
  }, [id, applyDocumentSnapshot, navigate]);

  const checkRemoteSync = useCallback(async () => {
    if (!id || !doc || document.visibilityState !== "visible") return;
    try {
      const sync = await api.syncDocument(id, expectedRevisionRef.current);
      if (sync.changed && sync.document) {
        if (isDirtyRef.current) {
          setSaveState("conflict");
        } else {
          applyDocumentSnapshot(sync.document);
          toast.info(`Synced rev ${sync.revision} live`);
        }
      } else if (sync.access_role !== doc.access_role) {
        const refreshed = await api.getDocument(id);
        applyDocumentSnapshot(refreshed);
      }
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        setDoc(null);
        setLoadError({ status: err.status, message: err.message });
      }
    }
  }, [id, doc, applyDocumentSnapshot]);

  useEffect(() => {
    if (!editor) return;
    void loadDocument();
  }, [editor, loadDocument, user?.id]);

  // Live Collaboration: WebSocket locally + graceful 3.5s sync polling fallback (serverless)
  useEffect(() => {
    if (!id || !doc) return;

    let closed = false;
    let ws: WebSocket | null = null;
    let pingTimer: number | null = null;

    const protocol = window.location.protocol === "https:" ? "wss" : "ws";
    const wsUrl = `${protocol}://${window.location.host}/api/documents/ws/${encodeURIComponent(id)}`;

    try {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => {
        if (closed) return;
        setLiveMode("ws");
        pingTimer = window.setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) ws.send("ping");
        }, 25000);
      };
      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as { type?: string; actor_id?: string };
          if (
            payload.type === "document_updated" &&
            payload.actor_id &&
            payload.actor_id !== user?.id
          ) {
            void checkRemoteSync();
          } else if (payload.type === "shares_updated" || payload.type === "attachments_updated") {
            void api
              .getDocument(id)
              .then((fresh) => {
                setDoc((prev) =>
                  prev
                    ? {
                        ...prev,
                        collaborators: fresh.collaborators,
                        attachment_count: fresh.attachment_count,
                        access_role: fresh.access_role,
                      }
                    : fresh
                );
              })
              .catch(() => void checkRemoteSync());
          } else if (payload.type === "document_deleted") {
            setDoc(null);
            setLoadError({ status: 404, message: "This document was deleted by its owner." });
          }
        } catch {
          // ignore non-JSON frame
        }
      };
      ws.onclose = () => {
        if (!closed) setLiveMode("poll");
      };
      ws.onerror = () => {
        if (!closed) setLiveMode("poll");
      };
    } catch {
      setLiveMode("poll");
    }

    const pollInterval = window.setInterval(() => {
      void checkRemoteSync();
    }, 3500);

    return () => {
      closed = true;
      if (pingTimer) window.clearInterval(pingTimer);
      window.clearInterval(pollInterval);
      ws?.close();
    };
  }, [id, doc?.id, user?.id, checkRemoteSync]);

  // Warn user if closing tab with unsaved edits
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirtyRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  // Keyboard shortcut Ctrl/Cmd + S to save immediately
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (canEditRef.current && doc) {
          void performSave();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [performSave, doc]);

  useEffect(() => {
    return () => {
      if (pendingTimerRef.current) {
        window.clearTimeout(pendingTimerRef.current);
      }
    };
  }, []);

  const handleTitleChange = (next: string) => {
    setTitle(next);
    latestTitleRef.current = next;
    if (!canEditRef.current) return;
    isDirtyRef.current = true;
    setSaveState("dirty");
    scheduleAutosave();
  };

  const handleSharesChanged = (nextShares: ShareRecord[]) => {
    setDoc((prev) => (prev ? { ...prev, collaborators: nextShares } : prev));
  };

  const isViewer = doc?.access_role === "viewer";
  const isOwner = doc?.access_role === "owner";

  return (
    <TooltipProvider delayDuration={250}>
      <div className="min-h-screen bg-background flex flex-col">
        {/* Subtle GSAP ScrollTrigger reading progress hairline (Sage #5B8266) */}
        <div className="fixed top-0 left-0 right-0 z-50 h-[2px] bg-transparent pointer-events-none">
          <div ref={progressBarRef} className="h-full w-full bg-sage origin-left scale-x-0" />
        </div>

        {/* Sticky Editor Header */}
        <header
          ref={stickyHeaderRef}
          className="sticky top-0 z-30 border-b border-border/80 bg-card/92 backdrop-blur-md transition-shadow"
        >
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6 py-2.5">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Button
                variant="ghost"
                size="icon"
                className="shrink-0"
                onClick={() => navigate("/")}
                aria-label="Back to documents"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>

              <div className="min-w-0 flex-1">
                {loading ? (
                  <Skeleton className="h-6 w-48" />
                ) : doc ? (
                  <>
                    <div className="group/title relative flex items-center max-w-md">
                      <input
                        type="text"
                        value={title}
                        disabled={isViewer}
                        maxLength={120}
                        placeholder="Untitled Document"
                        aria-label="Document title"
                        title={isViewer ? undefined : "Click to rename"}
                        onChange={(e) => handleTitleChange(e.target.value)}
                        onFocus={(e) => {
                          if (e.currentTarget.value === "Untitled Document") {
                            e.currentTarget.select();
                          }
                        }}
                        onBlur={() => {
                          if (isDirtyRef.current && title.trim()) {
                            void performSave(title);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            e.currentTarget.blur();
                            editor?.commands.focus("start");
                          }
                        }}
                        className="w-full truncate rounded px-1.5 pr-6 py-0.5 text-sm sm:text-base font-semibold text-foreground bg-transparent border border-transparent hover:border-border hover:bg-background/60 focus:border-sage focus:bg-background focus:outline-none disabled:opacity-90 disabled:hover:border-transparent disabled:hover:bg-transparent"
                      />
                      {!isViewer && (
                        <Pencil className="pointer-events-none absolute right-2 h-3 w-3 text-muted-foreground/60 opacity-0 transition-opacity group-hover/title:opacity-100 group-focus-within/title:opacity-0" />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 px-1.5 text-[11px] text-muted-foreground">
                      {doc.access_role === "owner" ? (
                        <span className="font-medium text-foreground/80">Owned</span>
                      ) : doc.access_role === "editor" ? (
                        <span className="font-medium text-sage-deep">Can edit</span>
                      ) : (
                        <span className="font-medium text-parchment-deep">View only</span>
                      )}
                      <span>·</span>
                      {saveState === "saving" && (
                        <span className="inline-flex items-center gap-1">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Saving…
                        </span>
                      )}
                      {saveState === "dirty" && <span>Unsaved</span>}
                      {saveState === "saved" && (
                        <span className="inline-flex items-center gap-1 text-sage-deep">
                          <CheckCircle2 className="h-3 w-3" />
                          Saved {lastSavedAt ? formatRelativeTime(lastSavedAt) : ""}
                        </span>
                      )}
                      {saveState === "conflict" && (
                        <span className="inline-flex items-center gap-1 text-parchment-deep font-medium">
                          <AlertTriangle className="h-3 w-3" />
                          Conflict
                        </span>
                      )}
                      {saveState === "error" && (
                        <button
                          type="button"
                          onClick={() => void performSave()}
                          className="inline-flex items-center gap-1 text-clay-deep underline hover:opacity-80"
                        >
                          <CloudOff className="h-3 w-3" />
                          Retry
                        </button>
                      )}
                      <span className="hidden sm:inline">·</span>
                      <span
                        title={
                          liveMode === "ws"
                            ? "Synced live with collaborators"
                            : "Auto-sync active"
                        }
                        className="hidden sm:inline-flex items-center gap-1 text-sage-deep"
                      >
                        <Radio className="h-3 w-3 text-sage" />
                        Live
                      </span>
                    </div>
                  </>
                ) : (
                  <span className="text-sm font-medium text-muted-foreground">Ajaia Docs</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {doc && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setHistoryOpen(true)}
                    className="gap-1.5 px-2.5"
                    title="Version history"
                  >
                    <History className="h-3.5 w-3.5" />
                    <span className="hidden md:inline text-xs">History</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAttachmentsOpen(true)}
                    className="gap-1.5 px-2.5"
                    title="Attachments"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    {doc.attachment_count > 0 && (
                      <span className="text-[11px] font-medium">{doc.attachment_count}</span>
                    )}
                  </Button>
                  <Button size="sm" onClick={() => setShareOpen(true)} className="gap-1.5 px-2.5 sm:px-3">
                    <Share2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Share</span>
                    {doc.collaborators.length > 0 && (
                      <span className="ml-0.5 rounded-full bg-primary-foreground/20 px-1.5 text-[10px] leading-4">
                        {doc.collaborators.length}
                      </span>
                    )}
                  </Button>
                </>
              )}
              <AccountSwitcher />
            </div>
          </div>
        </header>

        {/* Body */}
        <main className="mx-auto w-full max-w-4xl flex-1 px-3 sm:px-6 py-5 sm:py-7 space-y-4">
          {loading ? (
            <div className="space-y-4">
              <Skeleton className="h-11 w-full rounded-xl" />
              <Skeleton className="h-[520px] w-full rounded-xl" />
            </div>
          ) : loadError ? (
            <Card className="p-10 text-center space-y-4 mt-6">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-parchment-soft text-parchment-deep">
                <Lock className="h-5 w-5" />
              </span>
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-foreground">
                  {loadError.status === 404 ? "Document not found" : "Access restricted"}
                </h2>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  {loadError.message} Sign out and switch to an authorized account if you think you
                  should have access.
                </p>
              </div>
              <Button variant="outline" onClick={() => navigate("/")}>
                <ArrowLeft className="h-4 w-4" />
                Back to dashboard
              </Button>
            </Card>
          ) : doc ? (
            <>
              {isViewer && (
                <Alert variant="warning" className="items-center py-2.5 text-xs">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>
                    <strong>View only</strong> — ask <strong>{doc.owner.name}</strong> for edit
                    access to modify this document.
                  </span>
                </Alert>
              )}

              {saveState === "conflict" && (
                <Alert
                  variant="warning"
                  className="flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      Someone else saved a newer revision of this document. Reload to view the
                      latest version before continuing.
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void loadDocument()}
                    className="h-7 bg-card"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reload latest
                  </Button>
                </Alert>
              )}

              {/* Sticky Formatting Toolbar */}
              <div className="sticky top-[62px] z-20">
                <EditorToolbar editor={editor} disabled={isViewer} />
              </div>

              {/* Paper Editing Surface */}
              <Card className="ajaia-editor min-h-[580px] flex flex-col overflow-hidden shadow-[0_2px_12px_rgba(22,43,32,0.04)]">
                <div className="flex-1 px-6 sm:px-14 py-9 sm:py-12">
                  <EditorContent editor={editor} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-background/50 px-6 py-2.5 text-xs text-muted-foreground">
                  <div className="flex items-center gap-3">
                    <span>{wordCount} words</span>
                    <span className="font-mono text-[11px]">rev {doc.revision}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 opacity-60" />
                    <span>
                      Owner: <strong className="font-medium text-foreground">{doc.owner.name}</strong>
                    </span>
                    {doc.collaborators.length > 0 && (
                      <Badge variant="outline" className="text-[11px] px-2 py-0">
                        {doc.collaborators.length} shared
                      </Badge>
                    )}
                  </div>
                </div>
              </Card>
            </>
          ) : null}
        </main>

        {doc && (
          <>
            <ShareModal
              open={shareOpen}
              onOpenChange={setShareOpen}
              documentId={doc.id}
              documentTitle={title || doc.title}
              owner={doc.owner}
              isOwner={isOwner}
              collaborators={doc.collaborators}
              onSharesChanged={handleSharesChanged}
            />
            <VersionsModal
              open={historyOpen}
              onOpenChange={setHistoryOpen}
              documentId={doc.id}
              currentRevision={doc.revision}
              canEdit={!isViewer}
              onRestored={(restored) => applyDocumentSnapshot(restored)}
            />
            <AttachmentsModal
              open={attachmentsOpen}
              onOpenChange={setAttachmentsOpen}
              documentId={doc.id}
              canEdit={!isViewer}
              onCountChanged={(count) =>
                setDoc((prev) => (prev ? { ...prev, attachment_count: count } : prev))
              }
            />
          </>
        )}
      </div>
    </TooltipProvider>
  );
}
