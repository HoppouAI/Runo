import { useEffect } from "react";
import { useAuth } from "@/features/auth/use-auth";

export function setFavicon(href: string) {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link || link.getAttribute("href") === href) return;
  link.removeAttribute("type");
  link.href = href;
}

export function usePageTitle(title?: string | null) {
  const auth = useAuth().data;
  const brand = auth?.loginName || "OpenSuno";
  const icon = auth?.siteIcon || "/favicon.svg";
  useEffect(() => {
    document.title = title ? `${title} | ${brand}` : brand;
  }, [title, brand]);
  useEffect(() => {
    if (auth) setFavicon(icon);
  }, [auth, icon]);
}
