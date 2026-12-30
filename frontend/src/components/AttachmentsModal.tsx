import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Loader2, Paperclip, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import type { DocumentAttachment } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

interface AttachmentsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  canEdit: boolean;
  onCountChanged: (count: number) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AttachmentsModal({
  open,
  onOpenChange,
  documentId,
  canEdit,
  onCountChanged,
}: AttachmentsModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [attachments, setAttachments] = useState<DocumentAttachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadAttachments = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.listAttachments(documentId);
      setAttachments(data);
      onCountChanged(data.length);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not load attachments.");
    } finally {
      setLoading(false);
    }
  }, [documentId, onCountChanged]);

  useEffect(() => {
    if (open) {
      void loadAttachments();
    }
  }, [open, loadAttachments]);

  const handleUpload = async (file: File) => {
    if (file.size === 0) {
      toast.error("Cannot attach an empty file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Attachment exceeds the 5 MB limit.");
      return;
    }
    setUploading(true);
    try {
      const created = await api.uploadAttachment(documentId, file);
      const next = [created, ...attachments];
      setAttachments(next);
      onCountChanged(next.length);
      toast.success(`Attached "${created.filename}"`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (att: DocumentAttachment) => {
    setDeletingId(att.id);
    try {
      await api.deleteAttachment(documentId, att.id);
      const next = attachments.filter((item) => item.id !== att.id);
      setAttachments(next);
      onCountChanged(next.length);
      toast.success(`Removed "${att.filename}"`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not delete attachment.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Paperclip className="h-4 w-4 text-sage" />
            Attachments
          </DialogTitle>
          <DialogDescription>
            Keep reference files alongside this document (up to 5 MB each). Executable scripts and
            web files are not supported.
          </DialogDescription>
        </DialogHeader>

        {canEdit && (
          <div>
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUpload(file);
                e.target.value = "";
              }}
            />
            <Button
              variant="outline"
              className="w-full border-dashed h-11 justify-center gap-2 bg-background/60 hover:bg-secondary/60"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin text-sage" />
              ) : (
                <UploadCloud className="h-4 w-4 text-sage" />
              )}
              {uploading ? "Uploading attachment…" : "Upload a file (max 5 MB)"}
            </Button>
          </div>
        )}

        <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1">
          {loading ? (
            Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-lg" />)
          ) : attachments.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-8">
              No files attached to this document yet.
            </p>
          ) : (
            attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">{att.filename}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatBytes(att.size_bytes)} ·{" "}
                    {att.uploaded_by_user?.name ?? "Team member"} ·{" "}
                    {formatRelativeTime(att.created_at)}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-foreground/80 hover:text-sage-deep hover:bg-sage-soft"
                    asChild
                  >
                    <a
                      href={api.getAttachmentDownloadUrl(documentId, att.id)}
                      download={att.filename}
                      aria-label={`Download ${att.filename}`}
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-clay-deep hover:bg-clay-soft"
                      disabled={deletingId === att.id}
                      onClick={() => void handleDelete(att)}
                      aria-label={`Delete ${att.filename}`}
                    >
                      {deletingId === att.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <DialogFooter>
          <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
