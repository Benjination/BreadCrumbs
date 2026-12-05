import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { CreateAccountPage } from "../features/auth/pages/CreateAccountPage";
import { LoginPage } from "../features/auth/pages/LoginPage";
import { JournalPage } from "../features/journal/pages/JournalPage";
import { FriendsPage } from "../features/friends/pages/FriendsPage";
import { FriendsFeedPage } from "../features/friends/pages/FriendsFeedPage";
import { PostDetailPage } from "../features/friends/pages/PostDetailPage";
import { SettingsPage } from "../features/settings/pages/SettingsPage";
import { SummaryReviewPage } from "../features/summaries/pages/SummaryReviewPage";
import { BrandLogo } from "../shared/components/BrandLogo";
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
type SignedInView = "journal" | "settings" | "friends" | "summaries" | "feed" | `post/${string}/${string}`;

function readSignedInView(): SignedInView {
  const parts = window.location.hash.replace(/^#\/?/, "").split("/");
  if (parts[0] === "post" && (parts.length === 3 || parts.length === 4) && parts.slice(1).every((part) => /^[\w-]+$/.test(part))) {
    return `post/${parts.slice(1).join("/")}` as SignedInView;
  }
  const route = parts[0];
  return route === "settings" || route === "friends" || route === "summaries" || route === "feed" ? route : "journal";
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authView, setAuthView] = useState<AuthView>("login");
  const [signedInView, setSignedInView] = useState<SignedInView>(readSignedInView);
  const [signOutError, setSignOutError] = useState("");

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setAuthReady(true);
      return;
    }

    try {
      return observeAuthState((currentUser) => {
        setUser(currentUser);
        if (!currentUser) {
          setSignedInView("journal");
          setAuthView("login");
          window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
        }
        setAuthReady(true);
      });
    } catch {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    function syncRouteFromLocation() {
      setSignedInView(readSignedInView());
    }

    window.addEventListener("hashchange", syncRouteFromLocation);
    window.addEventListener("popstate", syncRouteFromLocation);
    return () => {
      window.removeEventListener("hashchange", syncRouteFromLocation);
      window.removeEventListener("popstate", syncRouteFromLocation);
    };
  }, []);

  function navigateTo(view: SignedInView) {
    const nextHash = `#/${view}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    } else {
      setSignedInView(view);
    }
  }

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

  if (user) {
    if (signedInView.startsWith("post/")) {
      const [, ownerId, postId, commentId] = signedInView.split("/");
      return <PostDetailPage ownerId={ownerId} postId={postId} commentId={commentId} email={user.email ?? ""} onBack={() => navigateTo("feed")} onSignOut={handleSignOut} />;
    }

    if (signedInView === "summaries") {
      return <SummaryReviewPage email={user.email ?? ""} signOutError={signOutError} onBack={() => navigateTo("journal")} onOpenFeed={() => navigateTo("feed")} onSignOut={handleSignOut} />;
    }

    if (signedInView === "feed") {
      return <FriendsFeedPage email={user.email ?? ""} signOutError={signOutError} onBack={() => navigateTo("journal")} onOpenConnections={() => navigateTo("friends")} onOpenSummaries={() => navigateTo("summaries")} onOpenPost={(ownerId, postId) => navigateTo(`post/${ownerId}/${postId}`)} onSignOut={handleSignOut} />;
    }

    if (signedInView === "friends") {
      return (
        <FriendsPage
          email={user.email ?? ""}
          onBack={() => navigateTo("settings")}
          onGoToJournal={() => navigateTo("journal")}
          onOpenFeed={() => navigateTo("feed")}
          onSignOut={handleSignOut}
        />
      );
    }

    if (signedInView === "settings") {
      return (
        <SettingsPage
          email={user.email ?? ""}
          signOutError={signOutError}
          onBack={() => navigateTo("journal")}
          onManageFriends={() => navigateTo("friends")}
          onSignOut={handleSignOut}
        />
      );
    }

    return (
      <JournalPage
        email={user.email ?? ""}
        signOutError={signOutError}
        onOpenSettings={() => navigateTo("settings")}
        onOpenFriends={() => navigateTo("friends")}
        onOpenSummaries={() => navigateTo("summaries")}
        onOpenFeed={() => navigateTo("feed")}
        onOpenPost={(ownerId, postId, commentId) => navigateTo(`post/${ownerId}/${postId}/${commentId}`)}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <main className="app-shell">
      <BrandLogo className="auth-brand" />

      {!isFirebaseConfigured() && (
        <p className="setup-notice" role="status">
          Firebase setup needed: copy <strong>.env.example</strong> to <strong>.env.local</strong> and add the web app configuration from Firebase Project settings.
        </p>
      )}

      {authView === "login" ? (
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