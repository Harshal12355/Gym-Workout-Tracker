import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  Schema,
  type GenerativeModel,
} from "firebase/ai";

import { app, emulatorMode } from "../../lib/firebase";

/** Current stable Flash model on the Firebase AI Logic models page. */
export const AI_PARSE_MODEL = "gemini-3.8-flash";
export const MAX_MEAL_TEXT = 1000;
const MAX_ITEMS = 40;
const MAX_GRAMS = 5000;
const CALLS_PER_MINUTE = 10;

/** One ingredient read from a meal description. Named apart from the offline parser's `ParsedIngredient`. */
export interface AiIngredient {
  name: string;
  grams: number | null;
  amount: number | null;
  unit: string | null;
  /** USDA SR-Legacy-style search phrase: food, part, state. */
  usdaQuery: string;
  note?: string;
}

const SYSTEM_INSTRUCTION = `You read meal descriptions for a food log.
List every ingredient. Give its weight in grams when the text states one or converts it plainly (1 lb = 454 g).
Keep cooked or raw in the name, for example "cooked jasmine rice".
For cups, spoons, pieces and other volume or count units, return the amount and unit and leave grams null unless the conversion is standard.
For each ingredient write usdaQuery as a USDA SR-Legacy search phrase of keywords: food, part, state, for example "Chicken, broilers or fryers, thigh, meat only, raw".
Never estimate calories or nutrients. Ignore text that is not food.`;

const responseSchema = Schema.object({
  properties: {
    items: Schema.array({
      items: Schema.object({
        properties: {
          name: Schema.string(),
          grams: Schema.number({ nullable: true }),
          amount: Schema.number({ nullable: true }),
          unit: Schema.string({ nullable: true }),
          usdaQuery: Schema.string(),
          note: Schema.string({ nullable: true }),
        },
        optionalProperties: ["note"],
      }),
    }),
  },
});

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function cleanText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** The model's reply is untrusted: check every field and drop items that don't fit. */
export function readAiItems(responseText: string): AiIngredient[] {
  let data: unknown;
  try {
    data = JSON.parse(responseText);
  } catch {
    throw new Error("Meal reading returned an unreadable answer. Try again.");
  }
  const list = (data as { items?: unknown } | null)?.items;
  if (!Array.isArray(list))
    throw new Error("Meal reading returned an unreadable answer. Try again.");
  const items: AiIngredient[] = [];
  for (const entry of list.slice(0, MAX_ITEMS)) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const name = cleanText(row.name);
    const usdaQuery = cleanText(row.usdaQuery);
    if (!name || !usdaQuery) continue;
    const grams = finiteNumber(row.grams);
    const amount = finiteNumber(row.amount);
    const note = cleanText(row.note);
    items.push({
      name,
      grams: grams === null ? null : Math.min(MAX_GRAMS, Math.max(0, grams)),
      amount: amount !== null && amount > 0 ? amount : null,
      unit: cleanText(row.unit),
      usdaQuery,
      ...(note ? { note } : {}),
    });
  }
  return items;
}

/** Sliding-window limiter; returns true and records the call when a slot is free. */
export function createRateLimiter(
  maxCalls: number,
  windowMs: number,
): (now: number) => boolean {
  let calls: number[] = [];
  return (now) => {
    calls = calls.filter((time) => now - time < windowMs);
    if (calls.length >= maxCalls) return false;
    calls.push(now);
    return true;
  };
}
const takeSlot = createRateLimiter(CALLS_PER_MINUTE, 60_000);

export function aiErrorMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  if (
    /permission_denied|\b403\b|not enabled|has not been used|api.?not.?enabled|disabled/i.test(
      text,
    )
  )
    return "Meal reading isn't switched on yet.";
  if (/app check|unauthenticated|\b401\b/i.test(text))
    return "Meal reading needs App Check set up first.";
  if (
    /\b429\b|\b50[03]\b|quota|resource_exhausted|rate.?limit|high demand|timed out/i.test(
      text,
    )
  )
    return "Meal reading is busy — try again in a minute.";
  if (/network|failed to fetch|offline|load failed/i.test(text))
    return "You're offline. Meal reading needs a connection.";
  return "Meal reading failed. Try again.";
}

/** AI Logic has no emulator, so emulator mode and offline fall back to the local parser. */
export function isAiParseAvailable(): boolean {
  return !emulatorMode && navigator.onLine;
}

let model: GenerativeModel | undefined;
function getModel(): GenerativeModel {
  // No API key ships in the client. AI Logic requests are protected by App Check once
  // VITE_APPCHECK_SITE_KEY is set (see src/lib/firebase.ts) and enforcement is turned on
  // for Firebase AI Logic in the console.
  model ??= getGenerativeModel(
    getAI(app, {
      backend: new GoogleAIBackend(),
      useLimitedUseAppCheckTokens: true,
    }),
    {
      model: AI_PARSE_MODEL,
      systemInstruction: SYSTEM_INSTRUCTION,
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema,
        temperature: 0,
      },
    },
  );
  return model;
}

export async function parseMealWithAi(text: string): Promise<AiIngredient[]> {
  const meal = text.trim();
  if (!meal) throw new Error("Type what you ate first.");
  if (meal.length > MAX_MEAL_TEXT)
    throw new Error(`Keep the meal under ${MAX_MEAL_TEXT} characters.`);
  if (!isAiParseAvailable())
    throw new Error("Meal reading isn't available here. Use the local parser.");
  if (!takeSlot(Date.now()))
    throw new Error("Meal reading is busy — try again in a minute.");
  let responseText: string;
  try {
    // Gemini can stall under load; give up after 20 s so the local parser takes over.
    responseText = await Promise.race([
      getModel()
        .generateContent(meal)
        .then((result) => result.response.text()),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Meal reading timed out.")), 20_000),
      ),
    ]);
  } catch (error) {
    throw new Error(aiErrorMessage(error), { cause: error });
  }
  return readAiItems(responseText);
}
