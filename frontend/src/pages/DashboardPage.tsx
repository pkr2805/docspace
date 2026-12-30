import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FileText,
  Loader2,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AccountSwitcher } from "@/components/AccountSwitcher";
import { BrandMark } from "@/components/BrandMark";
import { ImportModal } from "@/components/ImportModal";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import { useScrollElevation, useScrollRevealBatch } from "@/lib/motion";
import type { AccessRole, DocumentSummary } from "@/lib/types";
import { formatRelativeTime, getInitials } from "@/lib/utils";

type FilterTab = "all" | "owned" | "shared";

function roleBadge(role: AccessRole) {
  if (role === "owner") {
    return <Badge variant="owned">Owned</Badge>;
  }
  if (role === "editor") {
    return (
      <Badge variant="editor">
        <span className="h-1.5 w-1.5 rounded-full bg-sage" />
        Shared · Can edit
      </Badge>
    );
  }
  return <Badge variant="viewer">Shared · View only</Badge>;
}

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [owned, setOwned] = useState<DocumentSummary[]>([]);
  const [shared, setShared] = useState<DocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<FilterTab>("all");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState("");
  const [importOpen, setImportOpen] = useState(false);

  const [renameTarget, setRenameTarget] = useState<DocumentSummary | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renaming, setRenaming] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<DocumentSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const headerRef = useRef<HTMLElement | null>(null);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);

  useScrollElevation(headerRef, "shadow-sm");

  const loadDocuments = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await api.listDocuments();
      setOwned(data.owned);
      setShared(data.shared);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate("/login");
        return;
      }
      if (!silent) {
        setError(err instanceof Error ? err.message : "Could not load documents.");
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments, user?.id]);

  // Gently sync dashboard every 8s when visible so newly shared docs appear automatically
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadDocuments(true);
      }
    }, 8000);
    return () => window.clearInterval(interval);
  }, [loadDocuments]);

  const filteredDocs = useMemo(() => {
    const base =
      tab === "owned"
        ? owned
        : tab === "shared"
          ? shared
          : [...owned, ...shared].sort(
              (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
            );
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return base;
    return base.filter((doc) => doc.title.toLowerCase().includes(trimmed));
  }, [owned, shared, tab, query]);

  useScrollRevealBatch(
    gridContainerRef,
    "[data-doc-card]",
    `${tab}-${filteredDocs.length}-${user?.id ?? ""}`
  );

  const handleOpenCreateDialog = () => {
    setNewDocTitle("");
    setCreateOpen(true);
  };

  const handleCreate = async (explicitTitle?: string) => {
    const finalTitle = (explicitTitle ?? newDocTitle).trim() || "Untitled Document";
    setCreating(true);
    try {
      const doc = await api.createDocument(finalTitle);
      setCreateOpen(false);
      setNewDocTitle("");
      navigate(`/docs/${doc.id}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not create document.");
    } finally {
      setCreating(false);
    }
  };

  const handleRenameSubmit = async () => {
    if (!renameTarget) return;
    const cleaned = renameValue.trim();
    if (!cleaned) {
      toast.error("Document title cannot be empty.");
      return;
    }
    setRenaming(true);
    try {
      await api.updateDocument(renameTarget.id, {
        title: cleaned,
        expected_revision: renameTarget.revision,
      });
      toast.success("Document renamed");
      setRenameTarget(null);
      await loadDocuments();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not rename document.");
    } finally {
      setRenaming(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteDocument(deleteTarget.id);
      toast.success(`Deleted "${deleteTarget.title}"`);
      setDeleteTarget(null);
      await loadDocuments();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not delete document.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header
        ref={headerRef}
        className="sticky top-0 z-30 border-b border-border/80 bg-card/90 backdrop-blur-md transition-shadow"
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 py-3">
          <BrandMark />
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="hidden sm:inline-flex"
              onClick={() => setImportOpen(true)}
            >
              <Upload className="h-3.5 w-3.5" />
              Import file
            </Button>
            <AccountSwitcher />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {/* Hero Header */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-foreground">
              Your documents
            </h1>
            <p className="text-sm text-muted-foreground">
              Signed in as <span className="font-medium text-foreground">{user?.name}</span> ·{" "}
              {owned.length} owned, {shared.length} shared with you.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              className="sm:hidden flex-1"
              onClick={() => setImportOpen(true)}
            >
              <Upload className="h-4 w-4" />
              Import
            </Button>
            <Button onClick={handleOpenCreateDialog} disabled={creating} className="flex-1 sm:flex-none">
              <Plus className="h-4 w-4" />
              New document
            </Button>
          </div>
        </section>

        {/* Filter Tabs + Search */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-border/70">
          <Tabs value={tab} onValueChange={(v) => setTab(v as FilterTab)}>
            <TabsList>
              <TabsTrigger value="all">All ({owned.length + shared.length})</TabsTrigger>
              <TabsTrigger value="owned">Owned by me ({owned.length})</TabsTrigger>
              <TabsTrigger value="shared">Shared with me ({shared.length})</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search documents by title..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-8 bg-card"
            />
          </div>
        </section>

        {/* Document Grid */}
        <div ref={gridContainerRef}>
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-44 rounded-xl" />
              ))}
            </div>
          ) : error ? (
            <Card className="p-8 text-center space-y-3 border-dashed">
              <p className="text-sm font-medium text-clay-deep">{error}</p>
              <Button variant="outline" size="sm" onClick={() => void loadDocuments()}>
                Try again
              </Button>
            </Card>
          ) : filteredDocs.length === 0 ? (
            <Card className="p-12 text-center space-y-3 border-dashed bg-card/70">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                <FileText className="h-5 w-5" />
              </span>
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  {query.trim()
                    ? `No documents match "${query.trim()}"`
                    : tab === "shared"
                      ? "Nothing shared with you yet"
                      : "No documents yet"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {query.trim()
                    ? "Try clearing your search filter."
                    : "Create a blank document or import a .txt, .md, or .docx draft to get started."}
                </p>
              </div>
              {!query.trim() && tab !== "shared" && (
                <div className="flex items-center justify-center gap-2 pt-2">
                  <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
                    <Upload className="h-3.5 w-3.5" />
                    Import file
                  </Button>
                  <Button size="sm" onClick={handleOpenCreateDialog}>
                    <Plus className="h-3.5 w-3.5" />
                    New document
                  </Button>
                </div>
              )}
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDocs.map((doc) => {
                const isOwner = doc.access_role === "owner";
                return (
                  <Card
                    key={doc.id}
                    data-doc-card
                    onClick={() => navigate(`/docs/${doc.id}`)}
                    className="group relative flex flex-col justify-between gap-4 p-5 transition-all cursor-pointer hover:border-sage hover:shadow-[0_6px_20px_rgba(22,43,32,0.06)]"
                  >
                    <div className="space-y-3 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        {roleBadge(doc.access_role)}
                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-[11px] text-muted-foreground">
                            {formatRelativeTime(doc.updated_at)}
                          </span>
                          {isOwner && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                  aria-label={`Options for ${doc.title}`}
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onSelect={() => {
                                    setRenameTarget(doc);
                                    setRenameValue(doc.title);
                                  }}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Rename
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() => setDeleteTarget(doc)}
                                  className="text-clay-deep focus:text-clay-deep focus:bg-clay-soft"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5 min-w-0">
                        <h3 className="font-semibold text-[15px] text-foreground truncate group-hover:text-sage-deep transition-colors">
                          {doc.title}
                        </h3>
                        <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed min-h-[2.4em]">
                          {doc.snippet || "Blank document — click to start writing."}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-border/70 text-xs text-muted-foreground">
                      <span className="truncate">
                        Owner:{" "}
                        <span className="font-medium text-foreground/90">
                          {doc.owner.id === user?.id ? "You" : doc.owner.name}
                        </span>
                      </span>

                      <div className="flex items-center gap-2 shrink-0">
                        {doc.attachment_count > 0 && (
                          <span
                            title={`${doc.attachment_count} attachment(s)`}
                            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"
                          >
                            <Paperclip className="h-3 w-3 opacity-70" />
                            {doc.attachment_count}
                          </span>
                        )}
                        {doc.collaborators.length > 0 ? (
                          <div className="flex items-center -space-x-1.5">
                            {doc.collaborators.slice(0, 3).map((c) => (
                              <Avatar key={c.user.id} className="h-5 w-5 border border-card">
                                <AvatarFallback
                                  className="text-[9px]"
                                  style={{ backgroundColor: c.user.avatar_color }}
                                >
                                  {getInitials(c.user.name)}
                                </AvatarFallback>
                              </Avatar>
                            ))}
                            {doc.collaborators.length > 3 && (
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-card bg-secondary text-[9px] font-medium text-foreground">
                                +{doc.collaborators.length - 3}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px]">
                            <Users className="h-3 w-3 opacity-60" />
                            Private
                          </span>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* New Document Naming Dialog */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setNewDocTitle("");
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>New document</DialogTitle>
            <DialogDescription>
              Name your document now, or leave blank to start as Untitled Document. You can rename
              it anytime inside the editor.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleCreate();
            }}
            className="space-y-4"
          >
            <Input
              autoFocus
              maxLength={120}
              value={newDocTitle}
              onChange={(e) => setNewDocTitle(e.target.value)}
              placeholder="e.g. Q2 Launch Plan"
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={creating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                Create document
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Import File Modal */}
      <ImportModal
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={(doc) => navigate(`/docs/${doc.id}`)}
      />

      {/* Rename Dialog */}
      <Dialog open={Boolean(renameTarget)} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename document</DialogTitle>
            <DialogDescription>Give this document a clear, descriptive title.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleRenameSubmit();
            }}
            className="space-y-4"
          >
            <Input
              autoFocus
              maxLength={120}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              placeholder="Document title"
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenameTarget(null)}
                disabled={renaming}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={renaming || !renameValue.trim()}>
                {renaming && <Loader2 className="h-4 w-4 animate-spin" />}
                Save name
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete document?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove{" "}
              <strong className="text-foreground">{deleteTarget?.title}</strong> and revoke access
              for all collaborators.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void handleDeleteConfirm();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
