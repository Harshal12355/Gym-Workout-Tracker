// Downloads Free Exercise DB images for mapped exercises only, from the pinned commit. Existing files are kept.
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const source = JSON.parse(
  await readFile("catalog/free-exercise-db.source.json", "utf8"),
);
const fedb = new Map(
  JSON.parse(await readFile("catalog/free-exercise-db.json", "utf8")).map(
    (entry) => [entry.id, entry],
  ),
);
const map = JSON.parse(
  await readFile("catalog/exercise-content-map.json", "utf8"),
);
const base = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${source.commit}/exercises/`;

let downloaded = 0;
let skipped = 0;
let bytes = 0;
for (const { fedbId } of Object.values(map)) {
  const images = fedb.get(fedbId).images;
  for (const [index, path] of images.entries()) {
    const target = join("public/exercise-images", fedbId, `${index}.jpg`);
    const present = await stat(target).then(
      (info) => info.size,
      () => 0,
    );
    if (present) {
      skipped += 1;
      bytes += present;
      continue;
    }
    const response = await fetch(
      base + path.split("/").map(encodeURIComponent).join("/"),
    );
    if (!response.ok)
      throw new Error(`Download failed: ${response.status} ${path}`);
    const data = Buffer.from(await response.arrayBuffer());
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data);
    downloaded += 1;
    bytes += data.length;
  }
}
await writeFile(
  "public/exercise-images/LICENSE.txt",
  `Exercise images from the Free Exercise DB, ${source.repository}, commit ${source.commit}.\nLicense: Unlicense (public domain). Downloaded by tools/fetch_exercise_images.mjs.\n`,
);
console.log(
  `${downloaded + skipped} images (${downloaded} downloaded, ${skipped} already present), ${(bytes / 1048576).toFixed(1)} MB`,
);
