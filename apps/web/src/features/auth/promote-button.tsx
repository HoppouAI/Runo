import { Button } from "@/components/ui/button";
import { usePromote } from "./use-auth";

export function PromoteButton({ id, promoted }: { id: string; promoted: boolean }) {
  const promote = usePromote();
  return (
    <Button
      variant={promoted ? "tertiary" : "secondary"}
      size="sm"
      className="shrink-0"
      disabled={promote.isPending}
      title={promoted ? "Puts them back under the song limit of the invite they joined with" : "Takes off the invite song limit. They keep their songs and sign in the same way."}
      onClick={() => promote.mutate({ id, promoted: !promoted })}
    >
      {promoted ? "Back to invite" : "Make full account"}
    </Button>
  );
}
