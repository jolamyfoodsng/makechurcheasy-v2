import { useTranslation } from "react-i18next";
import { useAuth } from "@/contexts/AuthContext";
import LoginPage from "@/pages/LoginPage";
import LoadingScreen from "./LoadingScreen";
import PreAppSupport from "./PreAppSupport";
import ProfileSetupDialog from "./ProfileSetupDialog";
import { isProfileSetupPending } from "@/services/authService";

/**
 * Wraps children and only renders them if the user is authenticated.
 * Shows the login screen otherwise.
 */
export default function AuthGate({ children }: { children: React.ReactNode }) {
  const { t: tr } = useTranslation();
  const { authenticated, loading, user, setUser } = useAuth();

  console.log("[AuthGate] render — authenticated:", authenticated, "loading:", loading);

  if (loading) {
    return <LoadingScreen variant="fullscreen" label={tr("ui.authenticating")} />;
  }

  if (!authenticated) {
    return (
      <>
        <LoginPage />
        <PreAppSupport />
      </>
    );
  }

  // New account from an email code: ask for a name (and church) before opening the app.
  if (user && isProfileSetupPending(user.id)) {
    return <ProfileSetupDialog onDone={setUser} />;
  }

  return <>{children}</>;
}
