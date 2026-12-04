import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import type { Session } from "@supabase/supabase-js";
import { LayoutDashboard, FileUp, ScanLine, Table2, Workflow, FlaskConical, ShieldCheck, History, ChevronDown, ChevronRight, Bell, Menu, LogOut, Building2, Scale, ArrowUpRight, Search, Loader2, X } from "lucide-react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { getAnalysis, getCorpus } from "@/lib/lexforge.functions";
import { disclaimer, type Clause, type Report } from "@/lib/legal";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";

export type SelectedAnalysis = { id: string; title: string; feature: string; jurisdictions: string[]; created_at: string; report: Report; clauses: Clause[]; amendment?: unknown };
type DocumentRow = { id: string; name: string; jurisdiction: string; storage_path: string; page_count: number; created_at: string };
type HistoryRow = { id: string; title: string; feature: string; jurisdictions: string[]; created_at: string; baseline_id: string | null };
type Workspace = { session: Session | null; authReady: boolean; documents: DocumentRow[]; documentCount: number; history: HistoryRow[]; analysisCount: number; selected: SelectedAnalysis | null; setSelected: (v: SelectedAnalysis | null) => void; openAnalysis: (id: string) => Promise<void>; corpus: Clause[]; refresh: () => Promise<void>; requestAuth: () => void; loading: boolean };
const Context = createContext<Workspace | null>(null);
export function useWorkspace() { const value = useContext(Context); if (!value) throw new Error("Workspace unavailable"); return value; }

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [selected, setSelected] = useState<SelectedAnalysis | null>(null);
  const queryClient = useQueryClient();
  const fetchCorpus = useServerFn(getCorpus);
  const fetchAnalysis = useServerFn(getAnalysis);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setAuthReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => { setSelected(null); }, [session?.user.id]);
  const { data, isFetching, error } = useQuery({ queryKey: ["workspace", session?.user.id], enabled: Boolean(session), queryFn: async () => {
    const [docs, analyses] = await Promise.all([
      supabase.from("legal_documents").select("id,name,jurisdiction,storage_path,page_count,created_at", { count: "exact" }).order("created_at", { ascending: false }).limit(500),
      supabase.from("analyses").select("id,title,feature,jurisdictions,created_at,baseline_id", { count: "exact" }).order("created_at", { ascending: false }).limit(100),
    ]);
    if (docs.error || analyses.error) throw new Error("Your workspace could not be loaded. Please try again.");
    return { documents: docs.data ?? [], history: analyses.data ?? [], documentCount: docs.count ?? 0, analysisCount: analyses.count ?? 0 };
  } });
  const corpusQuery = useQuery({ queryKey: ["corpus", session?.user.id], enabled: Boolean(session), queryFn: () => fetchCorpus() });
  const refresh = async () => { await Promise.all([queryClient.invalidateQueries({ queryKey: ["workspace"] }), queryClient.invalidateQueries({ queryKey: ["corpus"] })]); };
  const openAnalysis = async (id: string) => {
    try { const row = await fetchAnalysis({ data: { id } }); setSelected(row); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not open this analysis."); }
  };
  return <Context.Provider value={{ session, authReady, documents: session ? data?.documents ?? [] : [], documentCount: session ? data?.documentCount ?? 0 : 0, history: session ? data?.history ?? [] : [], analysisCount: session ? data?.analysisCount ?? 0 : 0, selected, setSelected, openAnalysis, corpus: session ? corpusQuery.data ?? [] : [], refresh, requestAuth: () => setAuthOpen(true), loading: isFetching }}>
    {error && <div role="alert" className="evidence-banner">{error.message}</div>}{children}
    <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
  </Context.Provider>;
}

function AuthDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [mode, setMode] = useState<"login" | "signup" | "reset">("login");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true);
    try {
      if (mode === "reset") { const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` }); if (error) throw error; toast.success("Check your email for a password reset link."); }
      else if (mode === "signup") { const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } }); if (error) throw error; if (data.session) onOpenChange(false); else toast.success("Check your email to confirm your account before signing in."); }
      else { const { error } = await supabase.auth.signInWithPassword({ email, password }); if (error) throw error; onOpenChange(false); }
    } catch (error) { toast.error(error instanceof Error ? error.message : "Sign-in failed."); } finally { setBusy(false); }
  }
  async function social(provider: "google" | "lovable") {
    setBusy(true);
    try { const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin }); if (result.error) throw result.error; if (!result.redirected) onOpenChange(false); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Sign-in failed."); } finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="auth-dialog"><div className="eyebrow">LEXFORGE WORKSPACE</div><DialogTitle>{mode === "reset" ? "Reset your password" : mode === "signup" ? "Create your account" : "Welcome back"}</DialogTitle><DialogDescription>Your documents and analyses stay private to your account.</DialogDescription>
    {mode !== "reset" && <div className="grid gap-3 mt-3"><Button variant="outline" className="google-button h-10" disabled={busy} onClick={() => social("google")}><GoogleLogo />Continue with Google</Button><Button variant="outline" className="h-10" disabled={busy} onClick={() => social("lovable")}><LovableMark />Continue with Lovable</Button><div className="text-center text-xs text-muted-foreground py-1">or continue with email</div></div>}
    <form onSubmit={submit} className="grid gap-4"><div><label className="field-label" htmlFor="auth-email">Email address</label><input id="auth-email" type="email" autoComplete="email" className="field-input" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>{mode !== "reset" && <div><label className="field-label" htmlFor="auth-password">Password</label><input id="auth-password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={8} className="field-input" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>}<Button className="h-10" disabled={busy}>{busy && <Loader2 className="animate-spin" />}{mode === "reset" ? "Send reset link" : mode === "signup" ? "Create account" : "Sign in"}</Button></form>
    <div className="flex justify-between"><Button variant="link" size="sm" onClick={() => setMode(mode === "signup" ? "login" : "signup")}>{mode === "signup" ? "Already have an account?" : "Create an account"}</Button><Button variant="link" size="sm" onClick={() => setMode(mode === "reset" ? "login" : "reset")}>{mode === "reset" ? "Back to sign in" : "Forgot password?"}</Button></div>
  </DialogContent></Dialog>;
}
function GoogleLogo() { return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>; }

const nav = [
  { to: "/", label: "Overview", icon: LayoutDashboard }, { to: "/documents", label: "Legal documents", icon: FileUp }, { to: "/analysis", label: "Product analysis", icon: ScanLine }, { to: "/conflicts", label: "Conflict matrix", icon: Table2 }, { to: "/solutions", label: "Technical solutions", icon: Workflow }, { to: "/amendments", label: "Amendment simulator", icon: FlaskConical }, { to: "/citations", label: "Citation verification", icon: ShieldCheck }, { to: "/history", label: "Analysis history", icon: History },
] as const;
export function WorkspaceShell({ children, title }: { children: ReactNode; title: string }) {
  const [mobile, setMobile] = useState(false); const [notifications, setNotifications] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { session, requestAuth } = useWorkspace();
  return <>{mobile && <div className="sidebar-backdrop" onClick={() => setMobile(false)} />}<aside className={`app-sidebar ${mobile ? "open" : ""}`}>
    <Link to="/" className="brand" onClick={() => setMobile(false)}><svg className="brand-symbol" viewBox="0 0 32 36" aria-hidden="true"><path d="M16 2 29 9v17l-13 8L3 26V9Z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="m10 11 6 4 6-4M16 15v13M10 18l6 4 6-4" fill="none" stroke="currentColor" strokeWidth="2"/></svg><div><div className="brand-name">LEXFORGE<span className="text-xs align-top ml-1">™</span></div><div className="brand-subtitle">Legal intelligence, engineered</div></div></Link>
    <div className="workspace-select"><span className="workspace-icon"><Building2 size={16}/></span><div className="flex-1"><div className="text-xs font-medium">Engineering workspace</div><div className="text-[10px] mt-1 text-sidebar-foreground/50">{session ? "Private workspace" : "Project demonstration"}</div></div><ChevronDown size={13}/></div>
    <div className="nav-label">WORKSPACE</div><nav className="nav-list">{nav.map((item) => <Link key={item.to} to={item.to} className={`nav-item ${path === item.to ? "active" : ""}`} onClick={() => setMobile(false)}><item.icon size={17} strokeWidth={1.7}/>{item.label}</Link>)}</nav>
    <div className="sidebar-footer"><div className="evidence-note"><ShieldCheck size={18} className="mb-2 text-sidebar-foreground"/><strong>Evidence. Not assumptions.</strong>Every finding starts with your legal corpus.</div><div className="user-control"><div className="avatar">{session ? (session.user.email ?? "LF").slice(0, 2).toUpperCase() : "LF"}</div><div className="flex-1 min-w-0"><div className="text-xs truncate">{session?.user.email ?? "Your workspace"}</div><div className="text-[10px] mt-1 text-sidebar-foreground/50">{session ? "Research account" : "Not signed in"}</div></div><Button variant="ghost" size="icon" title={session ? "Sign out" : "Sign in"} aria-label={session ? "Sign out" : "Sign in"} onClick={async () => { if (session) await supabase.auth.signOut(); else requestAuth(); }}><LogOut/></Button></div></div>
  </aside><div className="app-body"><header className="topbar"><div className="breadcrumb"><Button variant="ghost" size="icon" className="mobile-menu" aria-label="Open navigation" onClick={() => setMobile(true)}><Menu/></Button><span>Workspace</span><ChevronRight size={13}/><span className="text-foreground font-medium">{title}</span></div><div className="topbar-right"><span className="system-status"><span className="status-dot"/> Evidence-backed workspace</span><div className="relative"><Button variant="ghost" size="icon" aria-label="Notifications" title="Notifications" onClick={() => setNotifications(!notifications)}><Bell size={17}/></Button>{notifications && <div className="absolute right-0 top-11 w-60 z-40 bg-card border border-border rounded-md p-4 shadow-sm text-xs"><strong>Notifications</strong><p className="text-muted-foreground mt-2">No new notifications.</p></div>}</div>{!session && <Button variant="outline" size="sm" onClick={requestAuth}>Sign in <ArrowUpRight size={13}/></Button>}</div></header><main className="page-content">{children}<footer className="page-disclaimer"><Scale size={13} className="shrink-0"/>{disclaimer}<span className="ml-auto shrink-0 hidden md:block">LEXFORGE · v1.0</span></footer></main></div></>;
}

export function PageHeading({ eyebrow = "REGULATORY INTELLIGENCE", title, description, action }: { eyebrow?: string; title: string; description: string; action?: ReactNode }) { return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>; }
export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) { return <div className="empty-state"><div className="empty-icon"><Search size={20}/></div><h3>{title}</h3><p>{description}</p>{action}</div>; }
export function AuthRequired({ children }: { children: ReactNode }) { const { session, requestAuth, authReady } = useWorkspace(); if (!authReady) return <div className="progress-panel"><Loader2 className="animate-spin"/></div>; if (!session) return <div className="panel"><EmptyState title="A private workspace for your legal research" description="Sign in to upload documents, run analyses, and save your findings." action={<Button onClick={requestAuth}>Sign in to continue <ArrowUpRight/></Button>}/></div>; return children; }