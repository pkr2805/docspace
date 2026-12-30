import { useCallback, useEffect, useState } from "react";
import { History, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import type { DocumentDetail, DocumentVersion } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

interface VersionsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  currentRevision: number;
  canEdit: boolean;
  onRestored: (doc: DocumentDetail) => void;
}

export function VersionsModal({
  open,
  onOpenChange,
  documentId,
  currentRevision,
  canEdit,
  onRestored,
}: VersionsModalProps) {
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [loading, setLoading] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const loadVersions = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.listVersions(documentId);
      setVersions(data);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not load version history.");
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    if (open) {
      void loadVersions();
    }
  }, [open, loadVersions]);

  const handleRestore = async (version: DocumentVersion) => {
    setRestoringId(version.id);
    try {
      const updated = await api.restoreVersion(documentId, version.id);
      toast.success(`Restored revision ${version.revision} as rev ${updated.revision}`);
      onRestored(updated);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not restore version.");
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-sage" />
            Version history
          </DialogTitle>
          <DialogDescription>
            Previous saves are kept automatically (latest 25 versions). Restoring creates a new
            version so your history stays intact.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[360px] overflow-y-auto space-y-2 pr-1">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-lg" />)
          ) : versions.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-8">
              No saved versions yet.
            </p>
          ) : (
            versions.map((v, idx) => {
              const isCurrent = idx === 0 && v.revision === currentRevision;
              return (
                <div
                  key={v.id}
                  className="rounded-lg border border-border bg-background/60 p-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        rev {v.revision}
                      </span>
                      {isCurrent && <Badge variant="editor">Current</Badge>}
                      <span className="text-[11px] text-muted-foreground">
                        {formatRelativeTime(v.created_at)}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-foreground truncate">{v.title}</p>
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {v.snippet || "Blank document"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {v.author ? v.author.name : "Team member"} · {v.word_count} words
                    </p>
                  </div>

                  {canEdit && !isCurrent && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="shrink-0 h-7 text-xs"
                      disabled={restoringId !== null}
                      onClick={() => void handleRestore(v)}
                    >
                      {restoringId === v.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3 w-3" />
                      )}
                      Restore
                    </Button>
                  )}
                </div>
              );
            })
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
