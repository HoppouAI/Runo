import { studioColors, type StudioPerson } from "@runo/shared";
import { UserAvatar } from "@/features/auth/user-avatar";
import { cn } from "@/lib/cn";

export function personColor(id: string) {
  let sum = 0;
  for (const c of id) sum = (sum * 31 + c.charCodeAt(0)) >>> 0;
  return studioColors[sum % studioColors.length] as string;
}

export function Face({ person, className, ring }: { person: StudioPerson; className?: string; ring?: boolean }) {
  return (
    <span title={person.name} className={cn("inline-flex shrink-0 rounded-full", ring && "ring-2")} style={ring ? ({ "--tw-ring-color": personColor(person.id) } as React.CSSProperties) : undefined}>
      <UserAvatar user={{ avatarUrl: person.avatarUrl, displayName: person.name }} className={className} />
    </span>
  );
}

export function Faces({ people, most = 4, ring }: { people: StudioPerson[]; most?: number; ring?: boolean }) {
  const more = people.length - most;
  return (
    <span className={cn("flex shrink-0 items-center", ring ? "gap-2" : "gap-1")} aria-label={people.map((p) => p.name).join(", ")}>
      {people.slice(0, most).map((p) => (
        <Face key={p.id} person={p} ring={ring} className="size-6 text-[10px]" />
      ))}
      {more > 0 && <span className="text-xs text-foreground-tertiary">+{more}</span>}
    </span>
  );
}
