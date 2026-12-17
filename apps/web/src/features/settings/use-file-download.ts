import { runoFileBytes } from "@runo/shared";
import { toast } from "@/components/ui/toaster";
import { useDownloadFiles, useSetupState } from "@/features/setup/use-setup";

export type RunoFile = { path: string; label: string };

export const fileGb = (paths: string[]) => {
  const bytes = paths.reduce((n, p) => n + runoFileBytes(p), 0);
  if (!bytes) return "";
  return bytes < 1e8 ? `${Math.max(1, Math.round(bytes / 1e6))} MB` : `${(Math.round((bytes / 1e9) * 10) / 10).toFixed(1)} GB`;
};

export function useFileDownload() {
  const setup = useSetupState();
  const mutation = useDownloadFiles();
  const downloads = setup.data?.downloads ?? [];

  const active = (paths: string[]) => downloads.find((d) => paths.some((p) => d.id === `model:${p}`) && (d.state === "downloading" || d.state === "pending"));
  const can = (paths: string[]) => paths.length > 0 && paths.every((p) => runoFileBytes(p) > 0);
  const start = (label: string, files: RunoFile[]) =>
    mutation.mutate(files, {
      onSuccess: () => toast.success(`Started downloading ${label}`),
      onError: (err) => toast.error(err instanceof Error ? err.message : String(err)),
    });
  const card = (label: string, files: RunoFile[]) => {
    const paths = files.map((f) => f.path);
    return { download: active(paths), onDownload: can(paths) ? () => start(label, files) : undefined };
  };

  return { card };
}
