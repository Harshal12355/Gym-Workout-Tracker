// Builds catalog/exercise-content-map.json and research/exercise-mapping-review.csv from our catalog and the pinned Free Exercise DB.
// "exact" is computed; "proposed" entries are hand-picked below and need human review.
import { readFile, writeFile } from "node:fs/promises";

const ours = JSON.parse(
  await readFile("catalog/exercises.json", "utf8"),
).exercises;
// Entries without instructions would show an empty page, so they are never mapped.
const fedb = JSON.parse(
  await readFile("catalog/free-exercise-db.json", "utf8"),
).filter((entry) => entry.instructions.length > 0);
const accepted = new Set(
  (await readFile("research/exercise-mapping-verdicts.csv", "utf8"))
    .split("\n")
    .slice(1)
    .filter((line) => line.split(",")[1] === "ACCEPT")
    .map((line) => line.split(",")[0]),
);
const fedbById = new Map(fedb.map((entry) => [entry.id, entry]));
const ourById = new Map(ours.map((entry) => [entry.id, entry]));

// ourId -> [fedbId, why it is the same movement and equipment]
const proposals = {
  10020: ["Barbell_Side_Bend", "Standing side bend with a barbell."],
  10022: ["Dumbbell_Side_Bend", "Standing side bend with a dumbbell."],
  10028: ["Barbell_Curl", "Standing barbell biceps curl."],
  10029: ["Standing_Biceps_Cable_Curl", "Standing cable biceps curl."],
  10037: ["Concentration_Curls", "Seated dumbbell concentration curl."],
  10038: ["Incline_Dumbbell_Curl", "Dumbbell curl on an incline bench."],
  10040: ["Preacher_Curl", "Barbell preacher curl."],
  10050: ["Seated_Calf_Raise", "Seated calf raise on the machine."],
  10054: ["Standing_Calf_Raises", "Standing calf raise on the machine."],
  10063: ["Flat_Bench_Cable_Flyes", "Flat-bench cable fly."],
  10064: ["Dumbbell_Flyes", "Flat-bench dumbbell fly."],
  10066: ["Decline_Dumbbell_Flyes", "Decline dumbbell fly."],
  10067: ["Incline_Cable_Flye", "Incline cable fly."],
  10068: ["Incline_Dumbbell_Flyes", "Incline dumbbell fly."],
  10078: ["Bench_Press_-_With_Bands", "Bench press with bands."],
  10079: [
    "Barbell_Bench_Press_-_Medium_Grip",
    "Standard (medium grip) barbell bench press.",
  ],
  10090: ["Smith_Machine_Decline_Press", "Decline press on the Smith machine."],
  10092: ["Floor_Press", "Barbell floor press."],
  10093: [
    "Barbell_Incline_Bench_Press_-_Medium_Grip",
    "Standard-grip incline barbell press.",
  ],
  10094: ["Incline_Cable_Chest_Press", "Incline cable chest press."],
  10095: ["Incline_Dumbbell_Press", "Incline dumbbell press."],
  10098: [
    "Leverage_Incline_Chest_Press",
    "Leverage (plate-loaded) incline chest press machine.",
  ],
  10109: ["Ab_Crunch_Machine", "Seated ab crunch machine."],
  10111: [
    "Crunch_-_Legs_On_Exercise_Ball",
    "Crunch with legs on a stability (exercise) ball.",
  ],
  10122: ["Cable_Crunch", "Kneeling cable crunch."],
  10145: ["Pull_Through", "Cable pull-through."],
  10152: ["Good_Morning", "Barbell good morning."],
  10154: ["Rack_Pulls", "Barbell rack pull."],
  10155: ["Romanian_Deadlift", "Barbell Romanian deadlift."],
  10161: [
    "Stiff-Legged_Barbell_Deadlift",
    "Stiff-leg deadlift with a barbell.",
  ],
  10162: [
    "Stiff-Legged_Dumbbell_Deadlift",
    "Stiff-leg deadlift with dumbbells.",
  ],
  10164: [
    "Smith_Machine_Stiff-Legged_Deadlift",
    "Stiff-leg deadlift on the Smith machine.",
  ],
  10165: ["Sumo_Deadlift", "Barbell sumo deadlift."],
  10167: ["Barbell_Rear_Delt_Row", "Bent-over barbell rear-delt row."],
  10176: ["Dips_-_Triceps_Version", "Upright-torso triceps dip."],
  10178: ["Bench_Dips", "Triceps dip with hands on a bench."],
  10180: ["Drag_Curl", "Barbell drag curl."],
  10184: ["Face_Pull", "Cable face pull."],
  10195: [
    "Cable_Hammer_Curls_-_Rope_Attachment",
    "Cable hammer curl, rope attachment.",
  ],
  10196: ["Hammer_Curls", "Dumbbell hammer curl."],
  10199: ["Lying_Leg_Curls", "Lying leg curl machine."],
  10200: ["Seated_Leg_Curl", "Seated leg curl machine."],
  10228: ["Hip_Flexion_with_Band", "Hip flexion with a band."],
  10231: ["Lateral_Raise_-_With_Bands", "Lateral raise with bands."],
  10233: ["Side_Lateral_Raise", "Dumbbell side lateral raise."],
  10240: ["Leg_Extensions", "Leg extension machine."],
  10242: ["Leg_Press", "Leg press machine."],
  10273: ["Barbell_Step_Ups", "Barbell step-up."],
  10274: ["Dumbbell_Step_Ups", "Dumbbell step-up."],
  10281: ["Wrist_Roller", "Wrist roller with a weight."],
  10302: ["Freehand_Jump_Squat", "Bodyweight jump squat."],
  10308: ["Close-Grip_Front_Lat_Pulldown", "Close-grip lat pulldown."],
  10312: ["Straight-Arm_Pulldown", "Straight-arm cable pulldown."],
  10313: ["Wide-Grip_Lat_Pulldown", "Wide-grip lat pulldown."],
  10315: ["One_Arm_Lat_Pulldown", "Single-arm lat pulldown."],
  10329: ["Pullups", "Standard pull-up."],
  10335: ["Triceps_Pushdown", "Cable triceps pushdown."],
  10345: ["Pushups", "Standard push-up."],
  10349: ["Push-Up_Wide", "Wide-hand push-up."],
  10357: ["Standing_Dumbbell_Reverse_Curl", "Dumbbell reverse curl."],
  10369: [
    "External_Rotation_with_Band",
    "Shoulder external rotation with a band.",
  ],
  10370: [
    "External_Rotation_with_Cable",
    "Shoulder external rotation with a cable.",
  ],
  10371: ["External_Rotation", "Dumbbell shoulder external rotation."],
  10372: [
    "Internal_Rotation_with_Band",
    "Shoulder internal rotation with a band.",
  ],
  10376: ["Bent_Over_Two-Dumbbell_Row", "Bent-over row with two dumbbells."],
  10379: ["Reverse_Grip_Bent-Over_Rows", "Reverse-grip bent-over barbell row."],
  10401: [
    "Barbell_Shoulder_Press",
    "Standing barbell overhead press; check it is not the seated variant.",
  ],
  10408: [
    "Smith_Machine_Overhead_Shoulder_Press",
    "Overhead press on the Smith machine.",
  ],
  10411: ["Seated_Barbell_Military_Press", "Seated barbell overhead press."],
  10412: ["Seated_Dumbbell_Press", "Seated dumbbell overhead press."],
  10413: ["Machine_Shoulder_Military_Press", "Seated machine shoulder press."],
  10424: ["Barbell_Squat_To_A_Bench", "Barbell squat to a bench."],
  10425: ["Dumbbell_Squat_To_A_Bench", "Dumbbell squat to a bench."],
  10433: ["Hack_Squat", "Hack squat machine."],
  10435: ["Squats_-_With_Bands", "Squat with bands."],
  10440: ["Bodyweight_Squat", "Bodyweight squat."],
  10444: [
    "Plie_Dumbbell_Squat",
    "Plie is the wide-stance sumo squat with a dumbbell.",
  ],
  10476: ["Upright_Row_-_With_Bands", "Upright row with bands."],
  10479: ["Standing_Dumbbell_Upright_Row", "Standing dumbbell upright row."],
  10490: ["Clean", "Barbell clean."],
  10491: ["Clean_and_Press", "Barbell clean and press."],
  10496: ["Hang_Clean", "Barbell hang clean."],
  10497: ["Hang_Snatch", "Barbell hang snatch."],
  10498: ["Overhead_Squat", "Barbell overhead squat."],
  10499: ["Power_Clean", "Barbell power clean."],
  10500: ["Power_Snatch", "Barbell power snatch."],
  10502: ["Snatch", "Barbell snatch."],
  10504: ["Snatch_Pull", "Barbell snatch pull."],
  10505: ["Split_Jerk", "Barbell split jerk."],
  10512: ["Wide-Grip_Standing_Barbell_Curl", "Wide-grip barbell curl."],
  10513: ["Dumbbell_Rear_Lunge", "Backward (rear) lunge with dumbbells."],
};

const singular = (word) =>
  word.length > 3 && word.endsWith("s") && !word.endsWith("ss")
    ? word.slice(0, -1)
    : word;
// Our "Name · Equipment" suffix is folded into the name, as FEDB names carry the equipment word.
const key = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map(singular)
    .sort()
    .join(" ");

function fedbEquipment(exercise) {
  const [first = ""] = exercise.mainEquipment;
  const name = first.toLowerCase();
  if (!name) return ["body only"];
  if (name.includes("band")) return ["bands"];
  if (name.includes("cable")) return ["cable"];
  if (name.includes("kettlebell")) return ["kettlebells"];
  if (name === "barbell" || name === "dumbbell") return [name];
  // Smith machine entries are filed as machine or barbell depending on the entry.
  if (name.includes("smith")) return ["machine", "barbell"];
  if (name.includes("machine")) return ["machine"];
  return ["other"];
}

const byKey = new Map();
for (const entry of fedb)
  byKey.set(key(entry.name), [...(byKey.get(key(entry.name)) ?? []), entry]);

const map = {};
for (const exercise of ours) {
  const matches = (byKey.get(key(exercise.name)) ?? []).filter((entry) =>
    fedbEquipment(exercise).includes(entry.equipment ?? "body only"),
  );
  if (matches.length === 1)
    map[exercise.id] = {
      fedbId: matches[0].id,
      method: "exact",
      note: "Same name and compatible equipment.",
    };
}
for (const [ourId, [fedbId, note]] of Object.entries(proposals)) {
  if (!ourById.has(ourId)) throw new Error(`Unknown catalog id ${ourId}`);
  if (!fedbById.has(fedbId))
    throw new Error(`Unknown Free Exercise DB id ${fedbId}`);
  if (map[ourId]) throw new Error(`${ourId} is already an exact match`);
  if (
    !fedbEquipment(ourById.get(ourId)).includes(
      fedbById.get(fedbId).equipment ?? "body only",
    )
  )
    throw new Error(`Equipment mismatch for ${ourId}`);
  map[ourId] = { fedbId, method: "proposed", note };
}
// The reviewer's verdicts are the record: only accepted rows reach the map.
const pending = Object.keys(map).filter((ourId) => !accepted.has(ourId));
for (const ourId of pending) delete map[ourId];
const claimed = new Map();
for (const [ourId, entry] of Object.entries(map)) {
  if (claimed.has(entry.fedbId))
    throw new Error(
      `${entry.fedbId} is mapped from both ${claimed.get(entry.fedbId)} and ${ourId}`,
    );
  claimed.set(entry.fedbId, ourId);
}

await writeFile(
  "catalog/exercise-content-map.json",
  `${JSON.stringify(map, null, 2)}\n`,
);

// Only mapped exercises ship; the app never imports the full Free Exercise DB.
const content = Object.fromEntries(
  Object.entries(map).map(([ourId, { fedbId }]) => {
    const entry = fedbById.get(fedbId);
    return [
      ourId,
      {
        level: entry.level ?? null,
        mechanic: entry.mechanic ?? null,
        force: entry.force ?? null,
        primaryMuscles: entry.primaryMuscles,
        secondaryMuscles: entry.secondaryMuscles,
        instructions: entry.instructions,
        images: entry.images.map((image) => `/exercise-images/${image}`),
      },
    ];
  }),
);
await writeFile(
  "catalog/exercise-content.json",
  `${JSON.stringify(content)}\n`,
);

const quote = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
const rows = Object.entries(map)
  .map(([ourId, entry]) => ({
    ourId,
    entry,
    our: ourById.get(ourId),
    theirs: fedbById.get(entry.fedbId),
  }))
  .sort(
    (a, b) =>
      a.entry.method.localeCompare(b.entry.method) ||
      a.our.name.localeCompare(b.our.name),
  );
const header =
  "ourId,ourName,ourEquipment,fedbId,fedbName,fedbEquipment,method,note";
const lines = rows.map(({ ourId, entry, our, theirs }) =>
  [
    ourId,
    our.name,
    our.mainEquipment.join("; ") || "Bodyweight",
    theirs.id,
    theirs.name,
    theirs.equipment ?? "none",
    entry.method,
    entry.note,
  ]
    .map(quote)
    .join(","),
);
await writeFile(
  "research/exercise-mapping-review.csv",
  `${[header, ...lines].join("\n")}\n`,
);
const count = (method) =>
  rows.filter((row) => row.entry.method === method).length;
console.log(
  `exact ${count("exact")}, proposed ${count("proposed")}, unmapped ${ours.length - rows.length}`,
);
