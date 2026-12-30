import { Check, ChevronDown, LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/context/AuthContext";
import { getInitials } from "@/lib/utils";

export function AccountSwitcher({ onAccountSwitched }: { onAccountSwitched?: () => void }) {
  const { user, users, signInAsDemo, signOut } = useAuth();
  const navigate = useNavigate();

  if (!user) return null;

  const demoUsers = users.filter((u) => u.is_demo);

  const handleSwitch = async (targetId: string) => {
    if (targetId === user.id) return;
    try {
      const next = await signInAsDemo(targetId);
      toast.success(`Switched to ${next.name}`);
      onAccountSwitched?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not switch account.");
    }
  };

  const handleLogout = async () => {
    try {
      await signOut();
      navigate("/login");
    } catch {
      toast.error("Could not sign out.");
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-9 gap-2 pl-1.5 pr-2.5 bg-card border-border hover:bg-secondary"
        >
          <Avatar className="h-6 w-6">
            <AvatarFallback style={{ backgroundColor: user.avatar_color }}>
              {getInitials(user.name)}
            </AvatarFallback>
          </Avatar>
          <span className="hidden sm:inline text-xs font-medium text-foreground max-w-[120px] truncate">
            {user.name}
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <div className="text-xs font-medium text-foreground">{user.name}</div>
          <div className="text-xs text-muted-foreground truncate">{user.email}</div>
        </DropdownMenuLabel>
        {demoUsers.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Switch workspace account
            </DropdownMenuLabel>
            {demoUsers.map((u) => {
              const isCurrent = u.id === user.id;
              return (
                <DropdownMenuItem
                  key={u.id}
                  onSelect={() => void handleSwitch(u.id)}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar className="h-6 w-6 shrink-0">
                      <AvatarFallback style={{ backgroundColor: u.avatar_color }}>
                        {getInitials(u.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-foreground truncate">{u.name}</div>
                      <div className="text-[11px] text-muted-foreground truncate">{u.title}</div>
                    </div>
                  </div>
                  {isCurrent && <Check className="h-3.5 w-3.5 text-sage shrink-0" />}
                </DropdownMenuItem>
              );
            })}
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => void handleLogout()}
          className="text-clay-deep focus:text-clay-deep"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
