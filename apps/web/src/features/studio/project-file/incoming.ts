import type { StudioDoc, StudioFileAsset, StudioPresetSave } from "@runo/shared";

export type IncomingSound = { id: string; name: string; file: string; ext: string };

export type Incoming = {
  title: string;
  doc: (fonts: Map<string, string>) => StudioDoc;
  sounds: IncomingSound[];
  fonts: StudioFileAsset[];
  notes: string[];
  presets: StudioPresetSave[];
};
