import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/page-head";
import { Button } from "@/components/ui/button";
import { AuthRequired, WorkspaceShell } from "@/components/workspace";
import { toast } from "sonner";
export const Route = createFileRoute("/reset-password")({ head: () => pageHead("Reset your password", "Securely update the password for your private LEXFORGE research account."), component: ResetPassword });
function ResetPassword() {
  const [password, setPassword] = useState(""); const [confirm, setConfirm] = useState(""); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false);
  return <WorkspaceShell title="Reset password"><AuthRequired><form className="panel max-w-md mx-auto form-section" onSubmit={async (e) => { e.preventDefault(); if (password !== confirm) { toast.error("Passwords do not match."); return; } setBusy(true); const { error } = await supabase.auth.updateUser({ password }); setBusy(false); if (error) toast.error(error.message); else { setDone(true); toast.success("Password updated."); } }}><h1 className="text-xl font-semibold mb-5">{done ? "Your password is updated" : "Choose a new password"}</h1>{done ? <Button asChild><Link to="/">Back to workspace</Link></Button> : <><label className="field-label" htmlFor="new-password">New password</label><input id="new-password" type="password" autoComplete="new-password" required minLength={8} className="field-input mb-5" value={password} onChange={(e) => setPassword(e.target.value)}/><label className="field-label" htmlFor="confirm-password">Confirm password</label><input id="confirm-password" type="password" autoComplete="new-password" required minLength={8} className="field-input mb-5" value={confirm} onChange={(e) => setConfirm(e.target.value)}/><Button disabled={busy}>Update password</Button></>}</form></AuthRequired></WorkspaceShell>;
}