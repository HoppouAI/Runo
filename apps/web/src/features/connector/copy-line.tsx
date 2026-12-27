import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";

export function CopyLine({ text, label, big }: { text: string; label: string; big?: boolean }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () => void navigator.clipboard.writeText(text).then(() => setCopied(true), () => toast.error("Could not copy, select it and copy by hand"));
  const lines = text.includes("\n");
  return (
    <div className={cn("flex min-w-0 gap-2 rounded-xl bg-background-tertiary pr-1.5 pl-3.5", lines ? "items-start py-1.5" : "items-center", big ? "min-h-12" : "min-h-10")}>
      <code className={cn("min-w-0 flex-1 overflow-x-auto font-mono text-foreground-primary select-all scrollbar-hide", big ? "text-sm" : "text-xs leading-5", lines ? "py-1.5 whitespace-pre" : "whitespace-nowrap")}>{text}</code>
      <Button variant="ghost" size="icon-xs" aria-label={copied ? `Copied ${label}` : `Copy ${label}`} title={`Copy ${label}`} onClick={copy}>
        {copied ? <Check size={15} className="text-accent-success" /> : <Copy size={15} />}
      </Button>
    </div>
  );
}
