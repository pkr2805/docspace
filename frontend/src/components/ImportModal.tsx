import { useRef, useState, type DragEvent } from "react";
import { AlertCircle, FileText, Loader2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import type { DocumentDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

const ACCEPTED_EXTENSIONS = [".txt", ".md", ".docx"];
const MAX_BYTES = 5 * 1024 * 1024;

interface ImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: (doc: DocumentDetail) => void;
}

export function ImportModal({ open, onOpenChange, onImported }: ImportModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resetState = () => {
    setSelectedFile(null);
    setCustomTitle("");
    setError(null);
    setIsDragging(false);
  };

  const validateAndSelect = (file: File) => {
    setError(null);
    const lower = file.name.toLowerCase();
    const validExt = ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!validExt) {
      setSelectedFile(null);
      setError(`Unsupported file type. Please choose a .txt, .md, or .docx file.`);
      return;
    }
    if (file.size === 0) {
      setSelectedFile(null);
      setError("The selected file is empty.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setSelectedFile(null);
      setError("File exceeds the 5 MB upload limit.");
      return;
    }
    setSelectedFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) validateAndSelect(file);
  };

  const handleSubmit = async () => {
    if (!selectedFile) {
      setError("Please select a .txt, .md, or .docx file to import.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const doc = await api.importDocument(selectedFile, customTitle);
      toast.success(`Imported "${doc.title}"`);
      resetState();
      onOpenChange(false);
      onImported(doc);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Upload failed. Please check the file and try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) resetState();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Import file as document</DialogTitle>
          <DialogDescription>
            Supported formats: <strong className="text-foreground">.txt</strong>,{" "}
            <strong className="text-foreground">.md</strong>, and{" "}
            <strong className="text-foreground">.docx</strong> (max 5 MB). Content is converted
            into a new editable document preserving headings, emphasis, and lists.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            className={cn(
              "rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer bg-background/60 hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isDragging ? "border-sage bg-sage-soft/50" : "border-border"
            )}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".txt,.md,.docx,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) validateAndSelect(file);
                e.target.value = "";
              }}
            />
            {selectedFile ? (
              <div className="flex flex-col items-center gap-1.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sage-soft text-sage-deep">
                  <FileText className="h-5 w-5" />
                </span>
                <p className="text-sm font-medium text-foreground truncate max-w-full">
                  {selectedFile.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {(selectedFile.size / 1024).toFixed(1)} KB · Click to replace
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-foreground/80">
                  <UploadCloud className="h-5 w-5" />
                </span>
                <p className="text-sm font-medium text-foreground">
                  Drop a file here, or click to browse
                </p>
                <p className="text-xs text-muted-foreground">.txt, .md, or .docx · up to 5 MB</p>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="import-title" className="text-xs font-medium text-foreground">
              Document title <span className="text-muted-foreground font-normal">(optional)</span>
            </label>
            <Input
              id="import-title"
              placeholder="Defaults to filename"
              value={customTitle}
              maxLength={120}
              onChange={(e) => setCustomTitle(e.target.value)}
            />
          </div>

          {error && (
            <Alert variant="destructive" className="py-2.5 text-xs">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={() => void handleSubmit()} disabled={!selectedFile || submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Import document
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
