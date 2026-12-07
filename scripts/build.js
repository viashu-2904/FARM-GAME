import { cpSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const DIST = path.join(ROOT, "dist");

const requiredFiles = [
  "index.html",
  "style.css",
  "game.js",
];

for (const relativePath of requiredFiles) {
  const fullPath = path.join(ROOT, relativePath);
  if (!statSync(fullPath, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`Build is missing required file: ${relativePath}`);
  }
  readFileSync(fullPath);
}

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

for (const relativePath of requiredFiles) {
  cpSync(path.join(ROOT, relativePath), path.join(DIST, relativePath));
}
cpSync(path.join(ROOT, "src"), path.join(DIST, "src"), { recursive: true });

console.log(`Static production build created at ${path.relative(ROOT, DIST)}/`);
