import type { ReactNode } from "react";
import { GoHome } from "./part-only";
import { useAuth } from "./use-auth";

export function StaffOnly({ children }: { children: ReactNode }) {
  const user = useAuth().data?.user;
  if (!user) return null;
  return user.role === "staff" ? children : <GoHome />;
}
