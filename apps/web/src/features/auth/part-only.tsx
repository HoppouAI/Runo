import type { ReactNode } from "react";
import { Link, Navigate } from "react-router";
import { sitePartLabels, type SitePart } from "@runo/shared";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/panel";
import { useAuth } from "./use-auth";
import { homeFor, useParts } from "./use-parts";

export function PartOnly({ part, children }: { part: SitePart; children: ReactNode }) {
  const auth = useAuth().data;
  const parts = useParts();
  if (!auth) return <div className="h-full bg-background-primary" />;
  if (!auth.user || parts.includes(part)) return children;
  const ask = auth.quota?.inviterName || "whoever invited you";
  return (
    <div className="flex h-full min-h-dvh flex-col md:min-h-0">
      <EmptyState
        title={`${sitePartLabels[part]} isn't part of your invite`}
        body={`Ask ${ask} to add it if you need it.`}
        action={
          <Link to={homeFor(parts)} className={buttonClass("primary", "md")}>
            Go back
          </Link>
        }
      />
    </div>
  );
}

export function GoHome() {
  const loaded = !!useAuth().data;
  const parts = useParts();
  return loaded ? <Navigate to={homeFor(parts)} replace /> : null;
}
