export class AssistError extends Error {}

export function tidyCaption(text: string) {
  return text.replace(/\s+/g, " ").replace(/^["'\s]+|["'\s]+$/g, "").trim();
}

export function styleHint(styles: string) {
  const first = tidyCaption(styles).split(/(?<=\.)\s/)[0] ?? "";
  return first.length > 160 ? `${first.slice(0, 157).trimEnd()}...` : first;
}