import { useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  History,
  Loader2,
  Paperclip,
  Radio,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/BrandMark";
import { Alert } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import { useScrollRevealBatch } from "@/lib/motion";
import { getInitials } from "@/lib/utils";

export function LoginPage() {
  const { users, loading, signInAsDemo, signInWithPassword, register } = useAuth();
  const navigate = useNavigate();
  const pageRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [demoBusyId, setDemoBusyId] = useState<string | null>(null);

  const demoUsers = users.filter((u) => u.is_demo);

  useScrollRevealBatch(pageRef, "[data-scroll-reveal]", demoUsers.length);

  const handlePasswordSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const signedIn = await signInWithPassword(email, password);
      toast.success(`Welcome back, ${signedIn.name}`);
      navigate("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const created = await register({
        name,
        email,
        password,
        title: title.trim() || "Team Member",
      });
      toast.success(`Account created — welcome, ${created.name}!`);
      navigate("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create account.");
    } finally {
      setBusy(false);
    }
  };

  const handleDemoUser = async (userId: string) => {
    setError(null);
    setDemoBusyId(userId);
    try {
      const signedIn = await signInAsDemo(userId);
      toast.success(`Signed in as ${signedIn.name}`);
      navigate("/");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setDemoBusyId(null);
    }
  };

  return (
    <div ref={pageRef} className="min-h-screen bg-background">
      <header className="border-b border-border/80 bg-card/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <BrandMark />
          <Badge variant="editor" className="hidden sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-sage" />
            Live collaboration
          </Badge>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10 sm:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Intro Copy */}
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-sage" />
              Team document workspace
            </div>
            <h1 className="font-serif text-4xl sm:text-[2.75rem] font-semibold tracking-tight leading-[1.12] text-foreground">
              Write, collaborate, and keep every idea in one calm place.
            </h1>
            <p className="text-base text-muted-foreground leading-relaxed max-w-lg">
              Create structured documents, bring in existing drafts from{" "}
              <span className="font-medium text-foreground">.txt</span>,{" "}
              <span className="font-medium text-foreground">.md</span>, or{" "}
              <span className="font-medium text-foreground">.docx</span>, attach reference files,
              and share effortlessly with your team.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
              <div
                data-scroll-reveal
                className="rounded-xl border border-border bg-card p-3.5 space-y-1.5"
              >
                <Radio className="h-4 w-4 text-sage" />
                <p className="text-xs font-semibold text-foreground">Real-time Sync</p>
                <p className="text-xs text-muted-foreground leading-snug">
                  Changes stay up to date automatically across open tabs and collaborators.
                </p>
              </div>
              <div
                data-scroll-reveal
                className="rounded-xl border border-border bg-card p-3.5 space-y-1.5"
              >
                <History className="h-4 w-4 text-sage" />
                <p className="text-xs font-semibold text-foreground">Version History</p>
                <p className="text-xs text-muted-foreground leading-snug">
                  Every save is preserved so you can review or restore earlier drafts anytime.
                </p>
              </div>
              <div
                data-scroll-reveal
                className="rounded-xl border border-border bg-card p-3.5 space-y-1.5"
              >
                <Paperclip className="h-4 w-4 text-sage" />
                <p className="text-xs font-semibold text-foreground">File Attachments</p>
                <p className="text-xs text-muted-foreground leading-snug">
                  Keep briefs, spreadsheets, and supporting files right alongside your writing.
                </p>
              </div>
              <div
                data-scroll-reveal
                className="rounded-xl border border-border bg-card p-3.5 space-y-1.5"
              >
                <ShieldCheck className="h-4 w-4 text-sage" />
                <p className="text-xs font-semibold text-foreground">Simple Sharing</p>
                <p className="text-xs text-muted-foreground leading-snug">
                  Invite teammates by email as viewers or editors with clear ownership controls.
                </p>
              </div>
            </div>
          </div>

          {/* Auth Card */}
          <Card className="lg:col-span-6 p-6 space-y-5 shadow-[0_6px_24px_rgba(22,43,32,0.05)]">
            <Tabs
              value={mode}
              onValueChange={(v) => {
                setMode(v as "signin" | "signup");
                setError(null);
              }}
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="signin">Sign in</TabsTrigger>
                <TabsTrigger value="signup">Create account</TabsTrigger>
              </TabsList>

              <TabsContent value="signin" className="space-y-4">
                <form onSubmit={(e) => void handlePasswordSignIn(e)} className="space-y-3">
                  <div className="space-y-1.5">
                    <label htmlFor="login-email" className="text-xs font-medium text-foreground">
                      Email
                    </label>
                    <Input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="you@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="login-password" className="text-xs font-medium text-foreground">
                      Password
                    </label>
                    <Input
                      id="login-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>

                  {error && (
                    <Alert variant="destructive" className="py-2 text-xs">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </Alert>
                  )}

                  <Button type="submit" className="w-full" disabled={busy || demoBusyId !== null}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    Sign in
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup" className="space-y-4">
                <form onSubmit={(e) => void handleRegister(e)} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label htmlFor="reg-name" className="text-xs font-medium text-foreground">
                        Full name
                      </label>
                      <Input
                        id="reg-name"
                        type="text"
                        required
                        minLength={2}
                        placeholder="Alex Rivera"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="reg-title" className="text-xs font-medium text-foreground">
                        Role <span className="text-muted-foreground font-normal">(optional)</span>
                      </label>
                      <Input
                        id="reg-title"
                        type="text"
                        placeholder="Engineer"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="reg-email" className="text-xs font-medium text-foreground">
                      Email
                    </label>
                    <Input
                      id="reg-email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="alex@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="reg-password" className="text-xs font-medium text-foreground">
                      Password
                    </label>
                    <Input
                      id="reg-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      placeholder="At least 6 characters"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>

                  {error && (
                    <Alert variant="destructive" className="py-2 text-xs">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </Alert>
                  )}

                  <Button type="submit" className="w-full" disabled={busy || demoBusyId !== null}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    Create account
                  </Button>
                </form>
              </TabsContent>
            </Tabs>

            <div className="relative">
              <Separator />
              <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-2.5 text-[11px] text-muted-foreground whitespace-nowrap">
                Or continue with a sample account
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {loading
                ? Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full rounded-lg" />
                  ))
                : demoUsers.map((u) => {
                    const isBusy = demoBusyId === u.id;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        disabled={busy || demoBusyId !== null}
                        onClick={() => void handleDemoUser(u.id)}
                        className="group flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-2.5 py-2 text-left transition-all hover:border-sage hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar className="h-7 w-7 shrink-0">
                            <AvatarFallback
                              className="text-[10px]"
                              style={{ backgroundColor: u.avatar_color }}
                            >
                              {getInitials(u.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-foreground truncate">{u.name}</p>
                            <p className="text-[10px] text-muted-foreground truncate">{u.title}</p>
                          </div>
                        </div>
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-sage shrink-0" />
                        ) : (
                          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-sage-deep shrink-0" />
                        )}
                      </button>
                    );
                  })}
            </div>
            <p className="text-[11px] text-muted-foreground text-center">
              Sample account password: <code className="rounded bg-secondary px-1.5 py-0.5 text-foreground">demo1234</code>
            </p>
          </Card>
        </div>
      </main>
    </div>
  );
}
