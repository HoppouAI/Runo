import { AsyncLocalStorage } from "node:async_hooks";
import { HTTPException } from "hono/http-exception";
import type { User } from "@opensuno/shared";

type Scope = { user: User; actor: User | null };

const store = new AsyncLocalStorage<Scope>();

export const localUserId = "local";

export function runAs<T>(user: User, fn: () => T, actor: User | null = null): T {
  return store.run({ user, actor }, fn);
}

export function currentUser(): User | null {
  return store.getStore()?.user ?? null;
}

export function currentActor(): User | null {
  return store.getStore()?.actor ?? null;
}

export function currentUserId(): string {
  return store.getStore()?.user.id ?? localUserId;
}

export function isStaff() {
  return store.getStore()?.user.role === "staff";
}

export function requireStaff() {
  if (!isStaff()) throw new HTTPException(403, { message: "Only staff can change this" });
}
