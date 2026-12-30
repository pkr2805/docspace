import { useState, type FormEvent } from "react";
import { Check, Copy, Loader2, Lock, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import type { ShareRecord, ShareRole, User } from "@/lib/types";
import { cn, getInitials } from "@/lib/utils";

interface ShareModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  documentTitle: string;
  owner: User;
  isOwner: boolean;
  collaborators: ShareRecord[];
  onSharesChanged: (nextShares: ShareRecord[]) => void;
}

interface PendingShare {
  email: string;
  displayName?: string;
  role: ShareRole;
}

export function ShareModal({
  open,
  onOpenChange,
  documentId,
  documentTitle,
  owner,
  isOwner,
  collaborators,
  onSharesChanged,
}: ShareModalProps) {
  const { user, users } = useAuth();
  const [inviteEmail, setInviteEmail] = useState("");
  const [selectedRole, setSelectedRole] = useState<ShareRole>("editor");
  const [pendingShare, setPendingShare] = useState<PendingShare | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const candidates = users.filter(
    (u) => u.id !== owner.id && !collaborators.some((s) => s.user.id === u.id)
  );

  const resetDraft = () => {
    setInviteEmail("");
    setPendingShare(null);
  };

  // Stage quick-add user into the email box — do NOT send yet until user confirms Share -> OK
  const handleQuickAddSelect = (candidate: User) => {
    setInviteEmail(candidate.email);
    setPendingShare(null);
  };

  // Step 1: clicking "Share" opens confirmation — nothing sent to server yet
  const handleRequestShare = (e: FormEvent) => {
    e.preventDefault();
    const targetEmail = inviteEmail.trim().toLowerCase();
    if (!targetEmail) return;
    if (!targetEmail.includes("@") || !targetEmail.split("@")[1]?.includes(".")) {
      toast.error("Please enter a valid email address.");
      return;
    }
    const matched = users.find((u) => u.email.toLowerCase() === targetEmail);
    setPendingShare({
      email: targetEmail,
      displayName: matched?.name,
      role: selectedRole,
    });
  };

  // Step 2: clicking "OK" actually sends the share request
  const handleConfirmShare = async () => {
    if (!pendingShare) return;
    setBusyId("confirm");
    try {
      const res = await api.addShare(
        documentId,
        { email: pendingShare.email },
        pendingShare.role
      );
      onSharesChanged(res.shares);
      toast.success(
        `Shared with ${pendingShare.displayName ?? pendingShare.email} (${
          pendingShare.role === "editor" ? "Can edit" : "Can view"
        })`
      );
      resetDraft();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not share document.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleChange = async (targetUserId: string, nextRole: ShareRole) => {
    setBusyId(targetUserId);
    try {
      const res = await api.updateShareRole(documentId, targetUserId, nextRole);
      onSharesChanged(res.shares);
      toast.success(`Permission updated to ${nextRole === "editor" ? "Can edit" : "Can view"}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update role.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRevoke = async (targetUserId: string, targetName: string) => {
    setBusyId(targetUserId);
    try {
      const res = await api.revokeShare(documentId, targetUserId);
      onSharesChanged(res.shares);
      toast.success(`Removed ${targetName}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not remove collaborator.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/docs/${documentId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied — only authorized teammates can open it.");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy link automatically.");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) resetDraft();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share document</DialogTitle>
          <DialogDescription className="truncate">{documentTitle}</DialogDescription>
        </DialogHeader>

        {isOwner ? (
          <div className="space-y-3">
            <form
              onSubmit={handleRequestShare}
              className="flex flex-col sm:flex-row gap-2"
            >
              <Input
                type="email"
                placeholder="teammate@company.com"
                value={inviteEmail}
                onChange={(e) => {
                  setInviteEmail(e.target.value);
                  if (pendingShare) setPendingShare(null);
                }}
                className="flex-1 min-w-0"
                disabled={busyId !== null}
              />

              <Select
                value={selectedRole}
                onValueChange={(v) => {
                  const role = v as ShareRole;
                  setSelectedRole(role);
                  if (pendingShare) {
                    setPendingShare({ ...pendingShare, role });
                  }
                }}
                disabled={busyId !== null}
              >
                <SelectTrigger className="w-full sm:w-[116px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="editor">Can edit</SelectItem>
                  <SelectItem value="viewer">Can view</SelectItem>
                </SelectContent>
              </Select>

              <Button
                type="submit"
                disabled={!inviteEmail.trim() || busyId !== null}
                className="shrink-0"
              >
                <UserPlus className="h-4 w-4" />
                Share
              </Button>
            </form>

            {candidates.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground mr-0.5">Quick pick:</span>
                {candidates.slice(0, 5).map((c) => {
                  const isSelected = inviteEmail.trim().toLowerCase() === c.email.toLowerCase();
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => handleQuickAddSelect(c)}
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[11px] transition-colors disabled:opacity-50",
                        isSelected
                          ? "border-sage bg-sage-soft text-sage-deep font-medium"
                          : "border-border bg-background text-foreground hover:border-sage hover:bg-sage-soft/60"
                      )}
                    >
                      {isSelected ? `✓ ${c.name.split(" ")[0]}` : `+ ${c.name.split(" ")[0]}`}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Confirmation step — share is ONLY sent when user clicks OK */}
            {pendingShare && (
              <div className="rounded-lg border border-sage/50 bg-sage-soft/60 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-sage-deep leading-relaxed">
                  Share <strong>{documentTitle}</strong> with{" "}
                  <strong>{pendingShare.displayName ?? pendingShare.email}</strong> (
                  {pendingShare.role === "editor" ? "Can edit" : "Can view"})?
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 bg-card"
                    disabled={busyId !== null}
                    onClick={() => setPendingShare(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7"
                    disabled={busyId !== null}
                    onClick={() => void handleConfirmShare()}
                  >
                    {busyId === "confirm" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    OK
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Only {owner.name} (owner) can invite teammates or change access.</span>
          </div>
        )}

        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">People with access</p>
          <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
            {/* Owner Row */}
            <div className="flex items-center justify-between gap-3 bg-background/60 px-3 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar className="h-7 w-7 shrink-0">
                  <AvatarFallback style={{ backgroundColor: owner.avatar_color }}>
                    {getInitials(owner.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">
                    {owner.name} {user?.id === owner.id && "(You)"}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">{owner.email}</p>
                </div>
              </div>
              <Badge variant="owned" className="shrink-0">
                Owner
              </Badge>
            </div>

            {collaborators.map((share) => (
              <div
                key={share.user.id}
                className="flex items-center justify-between gap-2 bg-card px-3 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar className="h-7 w-7 shrink-0">
                    <AvatarFallback style={{ backgroundColor: share.user.avatar_color }}>
                      {getInitials(share.user.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-foreground truncate">
                      {share.user.name} {user?.id === share.user.id && "(You)"}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {share.user.email}
                    </p>
                  </div>
                </div>

                {isOwner ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <Select
                      value={share.role}
                      onValueChange={(v) =>
                        void handleRoleChange(share.user.id, v as ShareRole)
                      }
                      disabled={busyId === share.user.id}
                    >
                      <SelectTrigger className="h-7 w-[100px] text-xs px-2">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="editor">Can edit</SelectItem>
                        <SelectItem value="viewer">Can view</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-clay-deep hover:bg-clay-soft"
                      disabled={busyId === share.user.id}
                      onClick={() => void handleRevoke(share.user.id, share.user.name)}
                      aria-label={`Remove ${share.user.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <Badge variant={share.role === "editor" ? "editor" : "viewer"} className="shrink-0">
                    {share.role === "editor" ? "Can edit" : "Can view"}
                  </Badge>
                )}
              </div>
            ))}
          </div>
        </div>

        <Separator />

        <DialogFooter className="sm:justify-between">
          <Button variant="outline" size="sm" onClick={() => void handleCopyLink()}>
            {copied ? <Check className="h-3.5 w-3.5 text-sage" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy link"}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
