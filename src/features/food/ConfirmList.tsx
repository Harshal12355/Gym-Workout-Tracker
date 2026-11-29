import { useState } from "react";
import { Trash2 } from "lucide-react";
import { nutrientsFor, type Food, type FoodDb } from "../../domain/foodDb";
import {
  draftTotals,
  itemGrams,
  itemNutrients,
  itemProblem,
  type DraftItem,
} from "../../domain/foodLog";
import {
  recipeNutrients,
  type Meal,
  type Nutrients,
} from "../../domain/nutrition";
import {
  addFoodEntry,
  checkEntry,
  checkRecipe,
  reportFailure,
  saveRecipe,
  type NewFoodEntry,
  type NewRecipe,
} from "./api";
import { closeDialog } from "./closeDialog";
import { FoodDialog } from "./FoodDialog";
import { FoodSearch } from "./FoodSearch";

function macroLine(nutrients: Nutrients): string {
  const grams = (value: number | null | undefined) =>
    typeof value === "number" ? Math.round(value) : "—";
  return `P ${grams(nutrients.protein_g)} g · C ${grams(nutrients.carbs_g)} g · F ${grams(nutrients.fat_g)} g`;
}

function kcalText(nutrients: Nutrients): string {
  return typeof nutrients.kcal === "number"
    ? `${Math.round(nutrients.kcal)} kcal`
    : "— kcal";
}

function Row({
  item,
  onChange,
  onRemove,
  onChangeFood,
}: {
  item: DraftItem;
  onChange: (next: DraftItem) => void;
  onRemove: () => void;
  onChangeFood: (button: HTMLElement) => void;
}) {
  const { food } = item;
  const problem = itemProblem(item);
  const nutrients = itemNutrients(item);

  function choosePortion(value: string) {
    if (value === "")
      onChange({
        ...item,
        portion: null,
        gramsText: itemGrams(item) > 0 ? String(itemGrams(item)) : "",
      });
    else onChange({ ...item, portion: Number(value) });
  }

  return (
    <li className="foodDraft">
      <div className="foodDraftHead">
        <div>
          <strong>{food ? food.name : "No match found"}</strong>
          <small>You wrote “{item.label}”</small>
        </div>
        <button
          type="button"
          className="iconButton"
          aria-label={`Remove ${item.label}`}
          onClick={onRemove}
        >
          <Trash2 size={18} />
        </button>
      </div>
      <button
        type="button"
        className="secondary foodChange"
        aria-label={`Change food for ${item.label}`}
        onClick={(event) => onChangeFood(event.currentTarget)}
      >
        {food ? "Change food" : "Choose a food"}
      </button>
      {food && (
        <div className="foodPair">
          {food.portions.length > 0 && (
            <label>
              Measure
              <select
                value={item.portion ?? ""}
                aria-label={`Measure for ${item.label}`}
                onChange={(event) => choosePortion(event.target.value)}
              >
                <option value="">Grams</option>
                {food.portions.map((portion, index) => (
                  <option key={portion.label} value={index}>
                    {portion.label} ({Math.round(portion.grams)} g)
                  </option>
                ))}
              </select>
            </label>
          )}
          {item.portion === null ? (
            <label>
              Grams
              <input
                type="number"
                inputMode="decimal"
                min={0}
                aria-label={`Grams for ${item.label}`}
                value={item.gramsText}
                onChange={(event) =>
                  onChange({ ...item, gramsText: event.target.value })
                }
              />
            </label>
          ) : (
            <label>
              How many
              <input
                type="number"
                inputMode="decimal"
                min={0}
                aria-label={`Number of portions for ${item.label}`}
                value={item.countText}
                onChange={(event) =>
                  onChange({ ...item, countText: event.target.value })
                }
              />
            </label>
          )}
        </div>
      )}
      {item.hint && <p className="hint">{item.hint}</p>}
      {food && item.portion !== null && (
        <p className="hint">≈ {itemGrams(item)} g</p>
      )}
      {problem ? (
        <p className="foodProblem">{problem}</p>
      ) : (
        <p className="foodItemNutrition">
          <strong>{kcalText(nutrients)}</strong> {macroLine(nutrients)}
        </p>
      )}
    </li>
  );
}

function RecipeForm({
  uid,
  items,
  onSaved,
}: {
  uid: string;
  items: DraftItem[];
  onSaved: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const [servings, setServings] = useState("1");
  const [cooked, setCooked] = useState("");
  const [error, setError] = useState("");

  function save() {
    try {
      const ready = items.filter((item) => item.food && !itemProblem(item));
      const servingCount = Number(servings);
      const cookedWeightG = cooked.trim() === "" ? undefined : Number(cooked);
      const { per100g } = recipeNutrients(
        ready.map((item) => ({
          per100: nutrientsFor(item.food as Food, 100),
          grams: itemGrams(item),
        })),
        servingCount,
        cookedWeightG,
      );
      const recipe: NewRecipe = {
        name,
        ingredients: ready.map((item) => ({
          fdcId: item.barcode ?? String(item.food?.id),
          name: item.food?.name ?? item.label,
          grams: itemGrams(item),
          ...(item.barcode && {
            per100: nutrientsFor(item.food as Food, 100),
          }),
        })),
        cookedWeightG,
        servings: servingCount,
        per100g,
      };
      checkRecipe(recipe);
      reportFailure(saveRecipe(uid, recipe));
      onSaved(name.trim());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save.");
    }
  }

  return (
    <div className="foodRecipeForm">
      <label>
        Recipe name
        <input value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <div className="foodPair">
        <label>
          Servings
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={50}
            value={servings}
            onChange={(event) => setServings(event.target.value)}
          />
        </label>
        <label>
          Cooked weight (g, optional)
          <input
            type="number"
            inputMode="decimal"
            min={0}
            value={cooked}
            onChange={(event) => setCooked(event.target.value)}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button type="button" onClick={save}>
        Save recipe
      </button>
    </div>
  );
}

/** The confirm list: every matched ingredient with an editable amount, then the logging actions. */
export function ConfirmList({
  uid,
  db,
  items,
  setItems,
  meal,
  date,
  onLogged,
}: {
  uid: string;
  db: FoodDb;
  items: DraftItem[];
  setItems: (next: DraftItem[]) => void;
  meal: Meal;
  date: string;
  onLogged: () => void;
}) {
  const [changing, setChanging] = useState<string | null>(null);
  const [recipeOpen, setRecipeOpen] = useState(false);
  const [saved, setSaved] = useState("");
  const [logError, setLogError] = useState("");
  const totals = draftTotals(items);
  const blocked = items.some((item) => itemProblem(item) !== null);

  function replace(next: DraftItem) {
    setItems(items.map((item) => (item.key === next.key ? next : item)));
  }

  // One entry per ingredient, so each can be edited or deleted on its own later.
  function logMeal() {
    const entries: NewFoodEntry[] = items.map((item) => ({
      date,
      meal,
      name: (item.food?.name ?? item.label).slice(0, 160),
      source: item.barcode ? "barcode" : "usda",
      ref: item.barcode ?? String(item.food?.id),
      grams: itemGrams(item),
      nutrients: itemNutrients(item),
    }));
    // Check every entry before writing any, so a bad one never leaves half a meal behind.
    try {
      entries.forEach(checkEntry);
    } catch (cause) {
      setLogError(cause instanceof Error ? cause.message : "Could not log.");
      return;
    }
    reportFailure(
      Promise.all(entries.map((entry) => addFoodEntry(uid, entry))),
    );
    onLogged();
  }

  return (
    <section className="foodCard" aria-label="Confirm your meal">
      <h2>Confirm your meal</h2>
      <ul className="foodDrafts">
        {items.map((item) => (
          <Row
            key={item.key}
            item={item}
            onChange={replace}
            onRemove={() => setItems(items.filter((it) => it.key !== item.key))}
            onChangeFood={() => setChanging(item.key)}
          />
        ))}
      </ul>
      <p className="foodTotals">
        <strong>Total {kcalText(totals)}</strong> {macroLine(totals)}
      </p>
      {blocked && (
        <p className="hint">Fix or remove the items marked in red to log.</p>
      )}
      {logError && (
        <p role="alert" className="error">
          {logError}
        </p>
      )}
      <div className="foodActions">
        <button type="button" disabled={blocked} onClick={logMeal}>
          Log meal
        </button>
        <button
          type="button"
          className="secondary"
          disabled={blocked}
          aria-expanded={recipeOpen}
          onClick={() => setRecipeOpen(!recipeOpen)}
        >
          Save as recipe
        </button>
      </div>
      {recipeOpen && !blocked && (
        <RecipeForm
          uid={uid}
          items={items}
          onSaved={(name) => {
            setSaved(name);
            setRecipeOpen(false);
          }}
        />
      )}
      {saved && <p className="hint">Saved recipe “{saved}”.</p>}
      {changing && (
        <FoodDialog label="Choose a food" onClose={() => setChanging(null)}>
          <h2>Choose a food</h2>
          <FoodSearch
            db={db}
            onPick={(food) => {
              const item = items.find((it) => it.key === changing);
              if (item)
                replace({
                  ...item,
                  food,
                  portion: null,
                  gramsText:
                    itemGrams(item) > 0
                      ? String(itemGrams(item))
                      : item.gramsText,
                });
              setChanging(null);
            }}
          />
          <button
            type="button"
            className="secondary"
            onClick={(event) => closeDialog(event.currentTarget)}
          >
            Cancel
          </button>
        </FoodDialog>
      )}
    </section>
  );
}
