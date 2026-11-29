// Downloads the pinned Free Exercise DB (Unlicense) into catalog/. Re-running with the same commit gives the same bytes.
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";

export const COMMIT = "f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5";
const repository = "https://github.com/yuhonas/free-exercise-db";
const url = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${COMMIT}/dist/exercises.json`;

const response = await fetch(url);
if (!response.ok) throw new Error(`Download failed: ${response.status} ${url}`);
const bytes = Buffer.from(await response.arrayBuffer());
JSON.parse(bytes.toString("utf8"));
await writeFile("catalog/free-exercise-db.json", bytes);
const source = {
  repository,
  commit: COMMIT,
  license: "Unlicense",
  url,
  sha256: createHash("sha256").update(bytes).digest("hex"),
  fetchedAt: new Date().toISOString(),
};
await writeFile(
  "catalog/free-exercise-db.source.json",
  `${JSON.stringify(source, null, 2)}\n`,
);
console.log(`Saved ${bytes.length} bytes, sha256 ${source.sha256}`);
