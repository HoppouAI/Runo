import { useState } from "react";
import { useLocation } from "react-router";
import { ConnectorAsk, type ConnectorAccess } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/toaster";
import { AuthGate } from "@/features/auth/auth-gate";
import { Frame } from "@/features/auth/login-page";
import { useAuth } from "@/features/auth/use-auth";
import { UserAvatar } from "@/features/auth/user-avatar";
import { cn } from "@/lib/cn";
import { usePageTitle } from "@/lib/use-page-title";
import { useAnswerAsk, useConnectorAsk } from "./use-connector";

const choices: { value: ConnectorAccess; label: string; body: string }[] = [
  { value: "full", label: "Full access", body: "Make songs, change and delete things in your library and Studio, like you can." },
  { value: "read", label: "Only look", body: "Search, listen and check your library and projects. It can't change anything." },
];

function Ask() {
  const { search } = useLocation();
  const view = useConnectorAsk(search);
  const auth = useAuth().data;
  const answer = useAnswerAsk();
  const [access, setAccess] = useState<ConnectorAccess>("full");
  const [allowed, setAllowed] = useState(false);
  const name = auth?.loginName ?? "";
  usePageTitle("Connect an app");
  if (view.isPending) return <div className="h-dvh bg-background-primary" />;
  if (!view.data?.valid) {
    return (
      <Frame name={name}>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-lg font-medium">That app can't connect</h1>
          <p className="text-sm text-foreground-tertiary">{view.data?.reason ?? view.error?.message}</p>
        </div>
      </Frame>
    );
  }
  const { app, host, local } = view.data;
  const send = (allow: boolean) => {
    setAllowed(allow);
    answer.mutate({ ask: ConnectorAsk.parse(Object.fromEntries(new URLSearchParams(search))), allow, access });
  };
  if (answer.isSuccess) {
    return (
      <Frame name={name}>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-lg font-medium">{allowed ? `${app} is connected` : "Nothing was connected"}</h1>
          <p className="text-sm text-foreground-tertiary">Go back to the app. You can close this page.</p>
        </div>
      </Frame>
    );
  }
  return (
    <Frame name={name}>
      <div className="flex w-full flex-col gap-1.5">
        <h1 className="text-lg leading-6 font-medium wrap-anywhere">{app} wants to use your account</h1>
        <p className="text-sm text-foreground-tertiary">
          {local ? "It says it runs on this computer." : <>You go back to <span className="font-mono text-foreground-secondary">{host}</span> after this.</>} Only allow it if you just started this yourself.
        </p>
      </div>
      {auth?.user && (
        <div className="flex max-w-full items-center gap-2.5">
          <UserAvatar user={auth.user} className="size-7" />
          <span className="min-w-0 truncate text-sm">{auth.user.displayName}</span>
        </div>
      )}
      <div role="radiogroup" aria-label="What it can do" className="flex w-full flex-col gap-1.5 text-left">
        {choices.map((c) => (
          <button
            key={c.value}
            type="button"
            role="radio"
            aria-checked={access === c.value}
            onClick={() => setAccess(c.value)}
            className={cn("flex items-start gap-3 rounded-xl px-3.5 py-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus/60", access === c.value ? "bg-background-fog-thick" : "hover:bg-background-glass-thin")}
          >
            <span className={cn("mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border", access === c.value ? "border-accent-brand" : "border-foreground-inactive")}>{access === c.value && <span className="size-2 rounded-full bg-accent-brand" />}</span>
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">{c.label}</span>
              <span className="text-xs leading-5 text-foreground-tertiary">{c.body}</span>
            </span>
          </button>
        ))}
      </div>
      {answer.error && <p className="w-full rounded-lg bg-accent-error/10 px-3 py-2 text-sm text-accent-error">{answer.error.message}</p>}
      <div className="flex w-full flex-col gap-2">
        <Button variant="primary" size="lg" className="w-full" disabled={answer.isPending} onClick={() => send(true)}>
          Allow
        </Button>
        <Button variant="tertiary" size="md" className="w-full" disabled={answer.isPending} onClick={() => send(false)}>
          Don't allow
        </Button>
      </div>
      <p className="text-xs text-foreground-tertiary">You can remove it any time in Settings, under Connector.</p>
    </Frame>
  );
}

export function ConnectPage() {
  return (
    <>
      <AuthGate>
        <Ask />
      </AuthGate>
      <Toaster />
    </>
  );
}
