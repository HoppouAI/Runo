import { useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/toaster";
import { AuthGate } from "@/features/auth/auth-gate";
import { Frame } from "@/features/auth/login-page";
import { usePageTitle } from "@/lib/use-page-title";
import { say } from "../actions";
import { Face } from "./faces";
import { useInvite, useJoin } from "./use-people";

function Join({ token }: { token: string }) {
  const navigate = useNavigate();
  const { data, error } = useInvite(token);
  const join = useJoin(token);
  const already = data?.projectId;
  usePageTitle("Studio invite");
  useEffect(() => {
    if (already) void navigate(`/studio/${already}`, { replace: true });
  }, [already, navigate]);
  if (error) {
    return (
      <Frame name="">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-lg font-medium">This invite doesn't work</h1>
          <p className="text-sm text-foreground-tertiary">The link was turned off or replaced. Ask for a new one.</p>
        </div>
        <Link to="/studio" className="text-sm text-accent-brand hover:underline">
          Go to Studio
        </Link>
      </Frame>
    );
  }
  if (!data || already) return <Frame name="">{<p className="text-sm text-foreground-tertiary">Opening the invite</p>}</Frame>;
  return (
    <Frame name="">
      <div className="flex w-full flex-col items-center gap-3">
        <Face person={data.owner} className="size-12 text-lg" />
        <h1 className="text-lg font-medium wrap-anywhere">
          {data.owner.name} invited you to {data.title}
        </h1>
        <p className="text-sm text-foreground-tertiary">{data.rights.edit ? "You can both edit it at the same time." : "You can listen to it as it changes."} It shows up with your own Studio projects.</p>
      </div>
      <Button variant="primary" size="lg" className="w-full" disabled={join.isPending} onClick={() => join.mutate(undefined, { onSuccess: ({ projectId }) => void navigate(`/studio/${projectId}`, { replace: true }), onError: say })}>
        Join the project
      </Button>
    </Frame>
  );
}

export function StudioJoinPage() {
  const { token = "" } = useParams();
  return (
    <AuthGate>
      <Join token={token} />
      <Toaster />
    </AuthGate>
  );
}
