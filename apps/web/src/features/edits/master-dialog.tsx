import { useEffect, useState } from "react";
import { masterIntensities, masterIntensityInfo, masterStyleInfo, masterStyles, type MasterIntensity, type MasterStyle, type Song } from "@runo/shared";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { SlideTabs } from "@/components/ui/slide-tabs";
import { toast } from "@/components/ui/toaster";
import { useSongEdit } from "./audio-edit-dialog";

type Props = { song: Song; open: boolean; onOpenChange: (open: boolean) => void };

function Choice<T extends string>({ label, value, values, info, onChange }: { label: string; value: T; values: readonly T[]; info: Record<T, { label: string; hint: string }>; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-foreground-primary">{label}</span>
      <SlideTabs ariaLabel={label} value={value} onChange={onChange} options={values.map((v) => ({ value: v, label: info[v].label }))} />
      <span className="text-xs text-foreground-tertiary">{info[value].hint}</span>
    </div>
  );
}

export function MasterDialog({ song, open, onOpenChange }: Props) {
  const [style, setStyle] = useState<MasterStyle>("balanced");
  const [intensity, setIntensity] = useState<MasterIntensity>("medium");
  const edit = useSongEdit();

  useEffect(() => {
    if (!open) return;
    setStyle("balanced");
    setIntensity("medium");
  }, [open]);

  const submit = () => {
    edit.mutate(
      { songId: song.id, kind: "master", masterStyle: style, masterIntensity: intensity },
      {
        onSuccess: (r) => {
          toast.success(`Mastering ${r.song.title}`);
          onOpenChange(false);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Master"
      description={`A mastered copy of ${song.title} with EQ, compression and a limiter, brought up to release volume. The original stays as it is.`}
      footer={
        <>
          <Button variant="tertiary" size="md" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={submit} disabled={edit.isPending}>
            {edit.isPending ? "Starting" : "Master"}
          </Button>
        </>
      }
    >
      <Choice label="Sound" value={style} values={masterStyles} info={masterStyleInfo} onChange={setStyle} />
      <Choice label="Loudness" value={intensity} values={masterIntensities} info={masterIntensityInfo} onChange={setIntensity} />
    </Dialog>
  );
}
