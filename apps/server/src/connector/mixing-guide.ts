import { existsSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { connectorTool } from "@runo/shared";
import { config } from "../config";
import type { Host } from "./host";

const folder = resolve(config.root, "docs/mixing");
const topics = existsSync(folder)
  ? readdirSync(folder)
      .filter((name) => name.endsWith(".md") && name !== "README.md")
      .map((name) => name.slice(0, -3))
      .sort()
  : [];

const page = async (name: string) => (await readFile(resolve(folder, `${name}.md`), "utf8")).replace(/\[([\w-]+)\.md\]\([\w-]+\.md\)/g, "$1");

export const mixingGuide = topics.length > 0;

export const mixingTools = mixingGuide
  ? [
      connectorTool({
        name: "studio_mixing_guide",
        title: "Mixing and mastering guide",
        description:
          "How to mix, master and remix in Studio without being able to hear: starting settings for the real Studio effects, what the measurements mean, vocals, EQ, compression, low end, loudness, genres and fixing problems. Read working-method-for-ai before changing how a project sounds, then only the topics you need. Leave topic out for the list with when to read each.",
        input: { topic: z.enum(topics as [string, ...string[]]).optional() },
        read: true,
        run: (a, _host: Host) => page(a.topic ?? "README"),
      }),
    ]
  : [];
