import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname, relative } from "node:path";

const root = process.cwd();
const scanRoots = ["apps", "packages", "scripts"];
const skipDirs = new Set(["node_modules", "dist", ".vite", "public"]);
const codeExts = new Set([".ts", ".tsx", ".css", ".sql", ".mjs", ".js"]);
const maxLines = 400;
const dashes = /[\u2013\u2014]/;

type Problem = { file: string; line: number; message: string };
const problems: Problem[] = [];

function walk(dir: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue;
    const full = join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) walk(full, out);
    else if (codeExts.has(extname(name))) out.push(full);
  }
}

const blockOpen = "/" + "*";
const blockClose = "*" + "/";
const jsxOpen = "{" + blockOpen;

function isComment(line: string, ext: string) {
  const t = line.trim();
  if (t.startsWith(blockOpen) || t.startsWith(blockClose) || t.includes(jsxOpen)) return true;
  if (ext === ".sql") return t.startsWith("--");
  if (ext === ".css") return false;
  return t.startsWith("//") || t.startsWith("* ");
}

function checkFile(file: string) {
  const ext = extname(file);
  const rel = relative(root, file);
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  if (lines.length > maxLines) {
    problems.push({ file: rel, line: lines.length, message: `${lines.length} lines, limit is ${maxLines}` });
  }
  lines.forEach((line, i) => {
    if (isComment(line, ext)) problems.push({ file: rel, line: i + 1, message: "comment" });
    if (dashes.test(line)) problems.push({ file: rel, line: i + 1, message: "em or en dash" });
  });
}

const files: string[] = [];
for (const dir of scanRoots) {
  try {
    walk(join(root, dir), files);
  } catch {
    continue;
  }
}
files.forEach(checkFile);

if (problems.length === 0) {
  console.log(`style ok, ${files.length} files`);
  process.exit(0);
}
for (const p of problems) console.log(`${p.file}:${p.line} ${p.message}`);
console.log(`${problems.length} problems`);
process.exit(1);
