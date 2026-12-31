import "@/lib/legacy-storage";
import "@/lib/load-errors";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { QueryClientProvider } from "@tanstack/react-query";
import "@fontsource-variable/hanken-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "@/styles/theme.css";
import { Curtain } from "@/app/curtain";
import { router } from "@/app/router";
import { queryClient } from "@/lib/query-client";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Curtain />
    </QueryClientProvider>
  </StrictMode>,
);
