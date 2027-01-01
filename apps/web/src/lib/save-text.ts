export function saveText(name: string, ending: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name.replace(/[\\/:*?"<>|]/g, " ").trim() || "Lyrics"}.${ending}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
