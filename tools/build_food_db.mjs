// Builds public/food/usda-sr-legacy.v1.json from the USDA FoodData Central "SR Legacy" CSV download.
// Source data is public domain (CC0 1.0). Usage: node tools/build_food_db.mjs
// The raw zip is cached in .tools/cache/usda/ (gitignored) and verified against the pinned sha256.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const URL =
  "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip";
const SHA256 =
  "b80817294b8850530aaedf2e515c02593b1824f763a0ff356e5c2081643e6fd0";
const RELEASE = "2018-04";
const CACHE = ".tools/cache/usda";
const ZIP = `${CACHE}/sr.zip`;
const RAW = `${CACHE}/raw`;
const DIR = `${RAW}/FoodData_Central_sr_legacy_food_csv_2018-04`;
const OUT = "public/food/usda-sr-legacy.v1.json";

// key, display name, unit, USDA nutrient id. RAE, DFE and alpha-tocopherol are the
// label-style variants; energy is the plain kcal "Energy" row (1008).
export const NUTRIENTS = [
  ["kcal", "Energy", "kcal", 1008],
  ["protein_g", "Protein", "g", 1003],
  ["carbs_g", "Carbohydrate", "g", 1005],
  ["fat_g", "Total fat", "g", 1004],
  ["fiber_g", "Fibre", "g", 1079],
  ["sugar_g", "Total sugars", "g", 2000],
  ["sat_fat_g", "Saturated fat", "g", 1258],
  ["chol_mg", "Cholesterol", "mg", 1253],
  ["sodium_mg", "Sodium", "mg", 1093],
  ["potassium_mg", "Potassium", "mg", 1092],
  ["calcium_mg", "Calcium", "mg", 1087],
  ["iron_mg", "Iron", "mg", 1089],
  ["magnesium_mg", "Magnesium", "mg", 1090],
  ["phosphorus_mg", "Phosphorus", "mg", 1091],
  ["zinc_mg", "Zinc", "mg", 1095],
  ["vit_a_rae_ug", "Vitamin A (RAE)", "ug", 1106],
  ["vit_c_mg", "Vitamin C", "mg", 1162],
  ["vit_d_ug", "Vitamin D", "ug", 1114],
  ["vit_e_mg", "Vitamin E", "mg", 1109],
  ["vit_k_ug", "Vitamin K", "ug", 1185],
  ["thiamin_mg", "Thiamin", "mg", 1165],
  ["riboflavin_mg", "Riboflavin", "mg", 1166],
  ["niacin_mg", "Niacin", "mg", 1167],
  ["vit_b6_mg", "Vitamin B6", "mg", 1175],
  ["folate_dfe_ug", "Folate (DFE)", "ug", 1190],
  ["vit_b12_ug", "Vitamin B12", "ug", 1178],
];

/** Parses RFC 4180 CSV (quoted fields, doubled quotes, newlines inside quotes). */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function table(name) {
  const [header, ...rows] = parseCsv(
    readFileSync(`${DIR}/${name}.csv`, "utf8"),
  );
  return rows.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

const round = (v) => Math.round(v * 1000) / 1000;

async function ensureZip() {
  mkdirSync(CACHE, { recursive: true });
  if (!existsSync(ZIP)) {
    const response = await fetch(URL);
    if (!response.ok) throw new Error(`Download failed: ${response.status}`);
    writeFileSync(ZIP, Buffer.from(await response.arrayBuffer()));
  }
  const sha = createHash("sha256").update(readFileSync(ZIP)).digest("hex");
  if (sha !== SHA256) throw new Error(`sha256 mismatch: ${sha}`);
  execFileSync("unzip", ["-o", "-q", ZIP, "-d", RAW]);
}

function portionLabel(units, p) {
  const unit = units.get(p.measure_unit_id);
  const parts = [
    p.amount,
    unit === "undetermined" ? "" : unit,
    p.portion_description,
    p.modifier,
  ];
  return parts
    .filter((s) => s && s.trim())
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

async function main() {
  await ensureZip();
  const categories = new Map(
    table("food_category").map((c) => [c.id, c.description]),
  );
  const units = new Map(table("measure_unit").map((u) => [u.id, u.name]));
  const column = new Map(NUTRIENTS.map(([, , , id], i) => [String(id), i]));

  const foods = new Map();
  for (const f of table("food")) {
    if (f.data_type !== "sr_legacy_food") continue;
    foods.set(f.fdc_id, {
      id: Number(f.fdc_id),
      name: f.description,
      category: categories.get(f.food_category_id) ?? "",
      n: NUTRIENTS.map(() => null),
      portions: [],
    });
  }
  for (const r of table("food_nutrient")) {
    const food = foods.get(r.fdc_id);
    const i = column.get(r.nutrient_id);
    if (food && i !== undefined && r.amount !== "")
      food.n[i] = round(Number(r.amount));
  }
  const portions = table("food_portion").sort(
    (a, b) => Number(a.seq_num) - Number(b.seq_num),
  );
  for (const p of portions) {
    const food = foods.get(p.fdc_id);
    const grams = Number(p.gram_weight);
    const label = portionLabel(units, p);
    if (food && label && grams > 0)
      food.portions.push({ label, grams: round(grams) });
  }

  const list = [...foods.values()].sort((a, b) => a.id - b.id);
  const dataset = {
    version: 1,
    source: {
      name: "USDA FoodData Central, SR Legacy",
      url: URL,
      release: RELEASE,
      license: "CC0 1.0 / public domain",
      sha256: SHA256,
    },
    nutrients: NUTRIENTS.map(([key, name, unit]) => ({ key, name, unit })),
    foods: list,
  };
  mkdirSync("public/food", { recursive: true });
  const json = JSON.stringify(dataset);
  writeFileSync(OUT, json);
  console.log(
    `${list.length} foods, ${json.length} bytes, ${gzipSync(json).length} gzip`,
  );
  NUTRIENTS.forEach(([key], i) => {
    const have = list.filter((f) => f.n[i] !== null).length;
    console.log(`${key}: ${((100 * have) / list.length).toFixed(1)}%`);
  });
}

await main();
