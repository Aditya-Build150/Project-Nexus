import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, supabaseConfigured } from "./lib/supabase";

type AuthMode = "signin" | "signup" | "forgot" | "verify-reset";
type Props = { children: ReactNode };

export default function AuthGate({ children }: Props) {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!supabase) { setChecking(false); return; }
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setChecking(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setChecking(false);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({ email: email.trim(), password });
        if (authError) throw authError;
        if (!data.session) setNotice("Account created. Check your email to confirm the address, then sign in.");
      } else if (mode === "signin") {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
      } else if (mode === "forgot") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin
        });
        if (authError) throw authError;
        setMode("verify-reset");
        setNotice("If an account exists for this address, a password-reset code has been sent. Check your inbox and spam folder.");
      } else {
        const { error: verifyError } = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: resetCode.trim(),
          type: "recovery"
        });
        if (verifyError) throw verifyError;
        const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
        if (updateError) throw updateError;
        setPassword("");
        setNewPassword("");
        setResetCode("");
        setMode("signin");
        setNotice("Your password has been changed. Sign in with your new password.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed. Please try again.");
    } finally { setBusy(false); }
  }

  if (!supabaseConfigured) return <div className="nexus-auth-screen"><div className="nexus-auth-card"><h1>Supabase is not configured</h1><p>Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to the Vercel environment, then redeploy this preview.</p></div></div>;
  if (checking) return <div className="nexus-auth-screen"><div className="nexus-auth-card">Checking your Nexus account…</div></div>;
  if (session) return <>{children}</>;

  const title = mode === "signin" ? "Welcome back"
    : mode === "signup" ? "Create your Nexus account"
    : mode === "forgot" ? "Reset your password"
    : "Enter your reset code";

  return (
    <div className="nexus-auth-screen">
      <form className="nexus-auth-card" onSubmit={submit}>
        <div className="nexus-auth-mark">✦</div>
        <div className="nexus-auth-kicker">PERSONAL WORKSPACE</div>
        <h1>{title}</h1>
        <p>{mode === "signin" ? "Sign in with your own account. Your private workspace will be separated from other users."
          : mode === "signup" ? "Create your own private Nexus workspace."
          : mode === "forgot" ? "Enter your account email and we'll send a password-reset code."
          : "Enter the code from your email and choose a new password."}</p>
        <label htmlFor="nexus-auth-email">Email</label>
        <input id="nexus-auth-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" disabled={mode === "verify-reset"} />
        {(mode === "signin" || mode === "signup") && <>
          <label htmlFor="nexus-auth-password">Password</label>
          <input id="nexus-auth-password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters" />
        </>}
        {mode === "verify-reset" && <>
          <label htmlFor="nexus-reset-code">Email reset code</label>
          <input id="nexus-reset-code" type="text" inputMode="numeric" autoComplete="one-time-code" required value={resetCode} onChange={event => setResetCode(event.target.value)} placeholder="Enter the code from your email" />
          <label htmlFor="nexus-new-password">New password</label>
          <input id="nexus-new-password" type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={event => setNewPassword(event.target.value)} placeholder="At least 8 characters" />
        </>}
        {error && <div className="nexus-auth-error" role="alert">{error}</div>}
        {notice && <div className="nexus-auth-notice" role="status">{notice}</div>}
        <button type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : mode === "forgot" ? "Send reset code" : "Verify code and change password"}</button>
        {mode === "signin" && <button className="nexus-auth-switch" type="button" onClick={() => { setMode("forgot"); setError(""); setNotice(""); }}>Forgot password?</button>}
        {mode !== "verify-reset" && <button className="nexus-auth-switch" type="button" onClick={() => { setMode(mode === "signup" ? "signin" : "signup"); setError(""); setNotice(""); }}>
          {mode === "signup" ? "Already have an account? Sign in" : mode === "signin" ? "New to Nexus? Create an account" : "Back to sign in"}
        </button>}
        {mode === "verify-reset" && <button className="nexus-auth-switch" type="button" onClick={() => { setMode("forgot"); setResetCode(""); setNewPassword(""); setError(""); setNotice(""); }}>Request another code</button>}
        <small>Use an email address you can access. Never share your password or verification codes.</small>
      </form>
    </div>
  );
}
