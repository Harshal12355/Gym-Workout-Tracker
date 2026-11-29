import type { FoodDb } from "../../domain/foodDb";
import { parseIngredientLine } from "../../domain/foodParse";
import { draftFromReading, type DraftItem } from "../../domain/foodLog";

export interface MealReading {
  items: DraftItem[];
  /** Plain message when the AI reader failed and the local parser took over. */
  note: string;
}

function readLocally(text: string, db: FoodDb): DraftItem[] {
  return parseIngredientLine(text).map((parsed) =>
    draftFromReading(
      {
        name: parsed.query,
        query: parsed.query,
        grams: parsed.grams ?? null,
        amount: parsed.amount,
        unit: parsed.unit,
      },
      db,
    ),
  );
}

/**
 * Uses the AI reader when it is available and falls back to the local parser on any failure.
 * The AI module is imported on demand so firebase/ai stays out of the main bundle.
 */
export async function readMeal(text: string, db: FoodDb): Promise<MealReading> {
  const ai = await import("./aiParse").catch(() => null);
  if (!ai?.isAiParseAvailable())
    return { items: readLocally(text, db), note: "" };
  try {
    const found = await ai.parseMealWithAi(text);
    if (found.length)
      return {
        items: found.map((item) =>
          draftFromReading(
            {
              name: item.name,
              query: item.usdaQuery,
              grams: item.grams,
              amount: item.amount,
              unit: item.unit,
            },
            db,
          ),
        ),
        note: "",
      };
    return {
      items: readLocally(text, db),
      note: "Meal reading found no foods. Using the basic reader instead.",
    };
  } catch (cause) {
    const message =
      cause instanceof Error ? cause.message : "Meal reading failed.";
    return {
      items: readLocally(text, db),
      note: `${message} Using the basic reader instead.`,
    };
  }
}
