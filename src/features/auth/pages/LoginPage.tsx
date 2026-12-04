import { useState, type FormEvent } from "react";

interface LoginPageProps {
  onSubmit: (email: string, password: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onCreateAccount: () => void;
  onPasswordReset: (email: string) => Promise<void>;
  errorMessage: (error: unknown) => string;
}

export function LoginPage({
  onSubmit,
  onGoogleSignIn,
  onCreateAccount,
  onPasswordReset,
  errorMessage,
}: LoginPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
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
    setMessage("");
    try {
      await onGoogleSignIn();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await onPasswordReset(email);
      setMessage("If an account exists for that email, a password reset email is on its way.");
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-card" aria-labelledby="login-title">
      <p className="auth-kicker">Welcome back</p>
      <h1 id="login-title">Sign in to your journal</h1>
      <p className="auth-description">Your small moments are waiting right where you left them.</p>

      <button className="google-button" type="button" onClick={googleSignIn} disabled={busy}>
        <GoogleMark />
        Continue with Google
      </button>

      <div className="auth-divider"><span>or sign in with email</span></div>

      <form className="auth-form" onSubmit={submit}>
        <label htmlFor="login-email">Email</label>
        <input
          id="login-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          required
        />

        <div className="label-row">
          <label htmlFor="login-password">Password</label>
          <button className="text-button" type="button" onClick={resetPassword} disabled={busy || !email}>
            Forgot password?
          </button>
        </div>
        <input
          id="login-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Your password"
          required
        />

        {error && <p className="form-message error-message" role="alert">{error}</p>}
        {message && <p className="form-message success-message" role="status">{message}</p>}

        <button className="primary-button" type="submit" disabled={busy}>
          {busy ? "Please wait…" : "Sign in"}
        </button>
      </form>

      <p className="auth-switch">New to BreadCrumbs? <button className="text-button" type="button" onClick={onCreateAccount}>Create an account</button></p>
    </section>
  );
}

function GoogleMark() {
  return <span className="google-mark" aria-hidden="true">G</span>;
}