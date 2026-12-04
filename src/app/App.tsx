import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { CreateAccountPage } from "../features/auth/pages/CreateAccountPage";
import { LoginPage } from "../features/auth/pages/LoginPage";
import {
  createAccountWithEmail,
  getAuthErrorMessage,
  observeAuthState,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signOut,
} from "../features/auth/services/authService";
import { isFirebaseConfigured } from "../shared/firebase/firebaseApp";

type AuthView = "login" | "create-account";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authView, setAuthView] = useState<AuthView>("login");
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setAuthReady(true);
      return;
    }

    try {
      return observeAuthState((currentUser) => {
        setUser(currentUser);
        setAuthReady(true);
      });
    } catch {
      setAuthReady(true);
    }
  }, []);

  async function handleSignOut() {
    setSignOutError("");
    try {
      await signOut();
    } catch (error) {
      setSignOutError(getAuthErrorMessage(error));
    }
  }

  if (!authReady) {
    return <main className="app-shell"><p className="loading-message">Opening your journal…</p></main>;
  }

  return (
    <main className="app-shell">
      <header className="brand-lockup" aria-label="BreadCrumbs">
        <span className="brand-mark" aria-hidden="true">b</span>
        <span>BreadCrumbs</span>
      </header>

      {!isFirebaseConfigured() && (
        <p className="setup-notice" role="status">
          Firebase setup needed: copy <strong>.env.example</strong> to <strong>.env.local</strong> and add the web app configuration from Firebase Project settings.
        </p>
      )}

      {user ? (
        <section className="auth-card signed-in-card" aria-labelledby="signed-in-title">
          <p className="auth-kicker">You're signed in</p>
          <h1 id="signed-in-title">Welcome to BreadCrumbs</h1>
          <p className="auth-description">{user.email ?? "Your account is ready."}</p>
          <p className="coming-soon-note">Your journal entry screen will be connected here next.</p>
          {signOutError && <p className="form-message error-message" role="alert">{signOutError}</p>}
          <button className="secondary-button" type="button" onClick={handleSignOut}>Sign out</button>
        </section>
      ) : authView === "login" ? (
        <LoginPage
          onSubmit={signInWithEmail}
          onGoogleSignIn={signInWithGoogle}
          onCreateAccount={() => setAuthView("create-account")}
          onPasswordReset={sendPasswordReset}
          errorMessage={getAuthErrorMessage}
        />
      ) : (
        <CreateAccountPage
          onSubmit={createAccountWithEmail}
          onGoogleSignIn={signInWithGoogle}
          onLogin={() => setAuthView("login")}
          errorMessage={getAuthErrorMessage}
        />
      )}

      <footer className="app-footer">A little record of life, kept close.</footer>
    </main>
  );
}