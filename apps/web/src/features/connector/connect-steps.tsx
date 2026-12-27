import { useState, type ReactNode } from "react";
import { SegmentedTabs } from "@/components/ui/tabs";
import { Steps, Ui } from "@/features/guide/guide-ui";
import { CopyLine } from "./copy-line";

type AppId = "claude" | "chatgpt" | "code" | "codex" | "cursor" | "other";
type Setup = { url: string; open: boolean; token: string };

const apps: { value: AppId; label: string }[] = [
  { value: "claude", label: "Claude" },
  { value: "chatgpt", label: "ChatGPT" },
  { value: "code", label: "Claude Code" },
  { value: "codex", label: "Codex" },
  { value: "cursor", label: "Cursor" },
  { value: "other", label: "Other apps" },
];

const allow = "A Runo page opens. Check that the app is the one you came from, then press Allow.";

const guides: Record<AppId, (s: Setup) => ReactNode[]> = {
  claude: () => [
    <>
      In Claude on the web or in the desktop app, open <Ui>Customize</Ui>, then <Ui>Connectors</Ui>, and pick <Ui>Add custom connector</Ui>.
    </>,
    <>Name it Runo, paste the address above and press <Ui>Add</Ui>. Leave the sign in fields empty.</>,
    <>
      Press <Ui>Connect</Ui>. {allow}
    </>,
    <>On a Team or Enterprise plan an owner adds the connector first. Phones pick it up from your account.</>,
  ],
  chatgpt: () => [
    <>
      In ChatGPT on the web, open <Ui>Settings</Ui>, then <Ui>Apps</Ui>, then <Ui>Advanced settings</Ui>, and turn on <Ui>Developer mode</Ui>. Some plans only allow this for admins, or only let connectors read.
    </>,
    <>
      Go back to <Ui>Apps</Ui>, press <Ui>Create</Ui>, name it Runo, paste the address above and pick OAuth.
    </>,
    <>{allow}</>,
  ],
  code: ({ url, open, token }) => [
    <div className="flex flex-col gap-2">
      Run this in a terminal.
      <CopyLine label="command" text={`claude mcp add --transport http --scope user runo ${url}`} />
    </div>,
    ...(open
      ? []
      : [
          <>
            Start Claude Code, type <Ui>/mcp</Ui>, pick runo and sign in. {allow}
          </>,
          <div className="flex flex-col gap-2">
            To use a key instead of signing in, run this one.
            <CopyLine label="command with a key" text={`claude mcp add --transport http --scope user runo ${url} --header "Authorization: Bearer ${token}"`} />
          </div>,
        ]),
  ],
  codex: ({ url, open }) => [
    <div className="flex flex-col gap-2">
      Run this in a terminal.
      <CopyLine label="command" text={`codex mcp add runo --url ${url}`} />
    </div>,
    ...(open
      ? []
      : [
          <div className="flex flex-col gap-2">
            Then sign in. {allow}
            <CopyLine label="sign in command" text="codex mcp login runo" />
          </div>,
        ]),
  ],
  cursor: ({ url, open }) => [
    <div className="flex flex-col gap-2">
      <span>
        In Cursor, open the MCP settings and add a new server. It opens a file, put this in it.
      </span>
      <CopyLine label="Cursor settings" text={JSON.stringify({ mcpServers: { runo: { url } } }, null, 2)} />
    </div>,
    open ? <>Save it, and runo shows up in the list.</> : <>Save it, then press the sign in button next to runo. {allow}</>,
  ],
  other: ({ url, open, token }) => [
    <>Any app that can use a remote MCP server works. Pick streamable HTTP if it asks for a type, and give it the address above.</>,
    ...(open
      ? []
      : [
          <>If the app can sign in, it opens a Runo page by itself. {allow}</>,
          <div className="flex flex-col gap-2">
            If it can't sign in, make a key below and send it as a header.
            <CopyLine label="header" text={`Authorization: Bearer ${token}`} />
          </div>,
        ]),
    ...(url.startsWith("https://") ? [] : [<>Apps that run on other computers or on the web need this server to have a public https address.</>]),
  ],
};

export function ConnectSteps(setup: Setup) {
  const [app, setApp] = useState<AppId>("claude");
  const cloud = app === "claude" || app === "chatgpt";
  return (
    <div className="flex flex-col gap-5 py-4">
      <SegmentedTabs variant="underline" ariaLabel="App to connect" value={app} onChange={setApp} tabs={apps} />
      {cloud && !setup.url.startsWith("https://") && (
        <p className="text-sm leading-6 text-accent-warning">
          {app === "claude" ? "Claude" : "ChatGPT"} connects from the internet, so it can't reach {setup.url}. It needs a public https address for this server. Claude Code, Codex and Cursor on this computer work without one.
        </p>
      )}
      <div className="text-sm leading-6 text-foreground-secondary">
        <Steps items={guides[app](setup)} />
      </div>
    </div>
  );
}
