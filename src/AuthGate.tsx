import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, supabaseConfigured } from "./lib/supabase";

type Props = { children: ReactNode };

export default function AuthGate({ children }: Props) {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed. Please try again.");
    } finally { setBusy(false); }
  }

  if (!supabaseConfigured) return <div className="nexus-auth-screen"><div className="nexus-auth-card"><h1>Supabase is not configured</h1><p>Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to the Vercel environment, then redeploy this preview.</p></div></div>;
  if (checking) return <div className="nexus-auth-screen"><div className="nexus-auth-card">Checking your Nexus account…</div></div>;
  if (session) return <>{children}</>;
  return (
    <div className="nexus-auth-screen">
      <form className="nexus-auth-card" onSubmit={submit}>
        <div className="nexus-auth-mark">✦</div>
        <div className="nexus-auth-kicker">PERSONAL WORKSPACE</div>
        <h1>{mode === "signin" ? "Welcome back" : "Create your Nexus account"}</h1>
        <p>Sign in with your own account. Your private workspace will be separated from other users.</p>
        <label htmlFor="nexus-auth-email">Email</label>
        <input id="nexus-auth-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" />
        <label htmlFor="nexus-auth-password">Password</label>
        <input id="nexus-auth-password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters" />
        {error && <div className="nexus-auth-error" role="alert">{error}</div>}
        {notice && <div className="nexus-auth-notice" role="status">{notice}</div>}
        <button type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</button>
        <button className="nexus-auth-switch" type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); setNotice(""); }}>
          {mode === "signin" ? "New to Nexus? Create an account" : "Already have an account? Sign in"}
        </button>
        <small>Use an email address you can access. Never share your password or verification links.</small>
      </form>
    </div>
  );
}
