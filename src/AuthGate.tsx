import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, supabaseConfigured } from "./lib/supabase";

type AuthMode = "signin" | "signup" | "forgot" | "update-password";
type Props = { children: ReactNode };

export default function AuthGate({ children }: Props) {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!supabase) {
      setChecking(false);
      return;
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setChecking(false);

      if (event === "PASSWORD_RECOVERY") {
        setMode("update-password");
        setError("");
        setNotice("Your recovery link is verified. Choose a new password.");
      }
    });

    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) setError(sessionError.message);
      setSession(data.session);
      setChecking(false);
      setEmail(current => current || data.session?.user.email || "");
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password
        });
        if (authError) throw authError;
        if (!data.session) {
          setNotice("Account created. Check your email to confirm the address, then sign in.");
        }
      } else if (mode === "signin") {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        });
        if (authError) throw authError;
      } else if (mode === "forgot") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin
        });
        if (authError) throw authError;
        setNotice("If an account exists for this address, Supabase has sent a password-reset link. Open the email on this device, then follow the link back to Nexus. Check your spam folder too.");
      } else {
        const { error: updateError } = await supabase.auth.updateUser({
          password: newPassword
        });
        if (updateError) throw updateError;

        await supabase.auth.signOut();
        setPassword("");
        setNewPassword("");
        setMode("signin");
        setNotice("Your password has been changed. Sign in with your new password.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!supabaseConfigured) {
    return (
      <div className="nexus-auth-screen">
        <div className="nexus-auth-card">
          <h1>Supabase is not configured</h1>
          <p>Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to the Vercel environment, then redeploy this preview.</p>
        </div>
      </div>
    );
  }

  if (checking) {
    return <div className="nexus-auth-screen"><div className="nexus-auth-card">Checking your Nexus account…</div></div>;
  }

  if (session && mode !== "update-password") return <>{children}</>;

  const title = mode === "signin" ? "Welcome back"
    : mode === "signup" ? "Create your Nexus account"
    : mode === "forgot" ? "Reset your password"
    : "Choose a new password";

  return (
    <div className="nexus-auth-screen">
      <form className="nexus-auth-card" onSubmit={submit}>
        <div className="nexus-auth-mark">✦</div>
        <div className="nexus-auth-kicker">PERSONAL WORKSPACE</div>
        <h1>{title}</h1>
        <p>{mode === "signin" ? "Sign in with your own account. Your private workspace will be separated from other users."
          : mode === "signup" ? "Create your own private Nexus workspace."
          : mode === "forgot" ? "Enter your account email. Supabase will send a secure password-reset link."
          : "Your recovery link is verified. Enter and confirm a new password to finish resetting your account."}</p>

        {mode !== "update-password" && <>
          <label htmlFor="nexus-auth-email">Email</label>
          <input
            id="nexus-auth-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={event => setEmail(event.target.value)}
            placeholder="you@example.com"
            disabled={mode === "forgot" ? false : false}
          />
        </>}

        {(mode === "signin" || mode === "signup") && <>
          <label htmlFor="nexus-auth-password">Password</label>
          <input
            id="nexus-auth-password"
            type="password"
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            minLength={8}
            required
            value={password}
            onChange={event => setPassword(event.target.value)}
            placeholder="At least 8 characters"
          />
        </>}

        {mode === "update-password" && <>
          <label htmlFor="nexus-new-password">New password</label>
          <input
            id="nexus-new-password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={newPassword}
            onChange={event => setNewPassword(event.target.value)}
            placeholder="At least 8 characters"
          />
        </>}

        {error && <div className="nexus-auth-error" role="alert">{error}</div>}
        {notice && <div className="nexus-auth-notice" role="status">{notice}</div>}

        <button type="submit" disabled={busy}>
          {busy ? "Please wait…" : mode === "signin" ? "Sign in"
            : mode === "signup" ? "Create account"
            : mode === "forgot" ? "Send reset link"
            : "Update password"}
        </button>

        {mode === "signin" && <>
          <button className="nexus-auth-switch" type="button" onClick={() => { setMode("forgot"); setError(""); setNotice(""); }}>
            Forgot password?
          </button>
          <button className="nexus-auth-switch" type="button" onClick={() => { setMode("signup"); setError(""); setNotice(""); }}>
            New to Nexus? Create an account
          </button>
        </>}

        {(mode === "signup" || mode === "forgot") && <button className="nexus-auth-switch" type="button" onClick={() => { setMode("signin"); setError(""); setNotice(""); }}>
          Back to sign in
        </button>}

        {mode === "update-password" && <button className="nexus-auth-switch" type="button" onClick={() => { setMode("signin"); setError(""); setNotice(""); }}>
          Cancel password reset
        </button>}

        <small>Use an email address you can access. Never share your password or recovery link.</small>
      </form>
    </div>
  );
}
