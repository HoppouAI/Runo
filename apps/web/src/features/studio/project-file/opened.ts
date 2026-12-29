import { useEffect } from "react";
import { useSearchParams } from "react-router";
import { openProject, say } from "../actions";

type Launch = { files?: { getFile: () => Promise<File> }[] };
type LaunchQueue = { setConsumer: (use: (launch: Launch) => void) => void };

const taken = new Set<string>();

async function handedOver(id: string) {
  const res = await fetch(`/api/studio/handoff/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error("That file is not waiting anymore, open it again");
  const name = /filename\*=UTF-8''([^;]+)/.exec(res.headers.get("content-disposition") ?? "")?.[1];
  return new File([await res.blob()], name ? decodeURIComponent(name) : "Project.runo");
}

export function useOpenedFile(progress: (text: string) => void) {
  const [params, setParams] = useSearchParams();
  const id = params.get("open") ?? "";
  useEffect(() => {
    if (!id || taken.has(id)) return;
    taken.add(id);
    setParams({}, { replace: true });
    progress("Reading the project");
    handedOver(id).then(
      (file) => openProject(file, progress),
      (err: unknown) => {
        progress("");
        say(err);
      },
    );
  }, [id]);
  useEffect(() => {
    const queue = (window as { launchQueue?: LaunchQueue }).launchQueue;
    queue?.setConsumer(({ files = [] }) => {
      const [first] = files;
      if (first) void first.getFile().then((file) => openProject(file, progress), say);
    });
  }, []);
}
