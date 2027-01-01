export function ShinyText({ text }: { text: string }) {
  return (
    <span className="relative inline-block max-w-full truncate text-foreground-secondary">
      {text}
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-2/5 animate-shine-window overflow-hidden mask-[linear-gradient(120deg,transparent,black_50%,transparent)] motion-reduce:hidden">
        <span data-text={text} className="block w-[250%] animate-shine-text text-white before:block before:w-[calc(100%+0.04px)] before:truncate before:content-[attr(data-text)]" />
      </span>
    </span>
  );
}
