import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { useAuth } from "./use-auth";

export function StaffOnly({ children }: { children: ReactNode }) {
  const user = useAuth().data?.user;
  if (!user) return null;
  return user.role === "staff" ? children : <Navigate to="/create" replace />;
}
