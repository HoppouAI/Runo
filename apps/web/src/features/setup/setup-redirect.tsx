import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import { useAuth } from "@/features/auth/use-auth";
import { skipSetupKey } from "./plans";
import { useSettings, useSetupState } from "./use-setup";

export function SetupRedirect() {
  const staff = useAuth().data?.user?.role === "staff";
  return staff ? <StaffRedirect /> : null;
}

function StaffRedirect() {
  const setup = useSetupState();
  const settings = useSettings();
  const location = useLocation();
  const navigate = useNavigate();
  const s = setup.data;
  const fresh = !!s && !!settings.data && !s.engineInstalled && !s.downloading;

  useEffect(() => {
    if (!fresh || ["/setup", "/settings", "/studio"].some((path) => location.pathname.startsWith(path)) || sessionStorage.getItem(skipSetupKey)) return;
    void navigate("/setup", { replace: true });
  }, [fresh, location.pathname, navigate]);

  return null;
}
