import { useState, type FormEvent } from "react";

interface CreateAccountPageProps {
  onSubmit: (email: string, password: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onLogin: () => void;
  errorMessage: (error: unknown) => string;
}

export function CreateAccountPage({
  onSubmit,
  onGoogleSignIn,
  onLogin,
  errorMessage,
}: CreateAccountPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("Those passwords don't match yet.");
      return;
    }

    setBusy(true);
    try {
      await onSubmit(email, password);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  async function googleSignIn() {
    setBusy(true);
    setError("");
    try {
      await onGoogleSignIn();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-card" aria-labelledby="create-account-title">
      <p className="auth-kicker">Start collecting moments</p>
      <h1 id="create-account-title">Create your account</h1>
      <p className="auth-description">A quiet place to keep the little things that make up your days.</p>

      <button className="google-button" type="button" onClick={googleSignIn} disabled={busy}>
        <span className="google-mark" aria-hidden="true">G</span>
        Continue with Google
      </button>

      <div className="auth-divider"><span>or use your email</span></div>

      <form className="auth-form" onSubmit={submit}>
        <label htmlFor="signup-email">Email</label>
        <input
          id="signup-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          required
        />

        <label htmlFor="signup-password">Password</label>
        <input
          id="signup-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="At least 6 characters"
          minLength={6}
          required
        />

        <label htmlFor="signup-confirm-password">Confirm password</label>
        <input
          id="signup-confirm-password"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          placeholder="Type it one more time"
          minLength={6}
          required
        />

        {error && <p className="form-message error-message" role="alert">{error}</p>}

        <button className="primary-button" type="submit" disabled={busy}>
          {busy ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="auth-switch">Already have an account? <button className="text-button" type="button" onClick={onLogin}>Sign in</button></p>
    </section>
  );
}