import { useEffect, type ReactNode } from "react";
import { toast } from "@/components/ui/toaster";
import { useAuth } from "./use-auth";
import { LoginPage, WaitingPage } from "./login-page";
import { ImpersonationPill } from "@/features/staff/impersonation-pill";

export function AuthGate({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const state = auth.data;
  const refetch = auth.refetch;
  const waiting = state?.user && (state.user.role === "pending" || state.user.role === "banned") && (state.mode === "discord" || !!state.actor);

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void refetch(), 15_000);
    return () => clearInterval(timer);
  }, [waiting, refetch]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const error = params.get("login_error");
    if (!error || !state?.user) return;
    toast.error(error);
    params.delete("login_error");
    window.history.replaceState(null, "", `${window.location.pathname}${params.size ? `?${params.toString()}` : ""}`);
  }, [state?.user]);

  if (!state) return <div className="h-dvh bg-background-primary" />;
  if (state.mode === "discord" && !state.user) return <LoginPage ready={state.discordReady} name={state.loginName} />;
  return (
    <>
      {waiting && state.user ? <WaitingPage user={state.user} name={state.loginName} /> : children}
      <ImpersonationPill />
    </>
  );
}
