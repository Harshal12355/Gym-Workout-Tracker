import { useState } from "react";
import { nutrientsFor, type FoodDb } from "../../domain/foodDb";
import { recipeLog, recipeWeightG } from "../../domain/foodLog";
import {
  recipeNutrients,
  type Meal,
  type Nutrients,
  type Recipe,
} from "../../domain/nutrition";
import { useRows } from "../../lib/data";
import {
  addFoodEntry,
  checkEntry,
  checkRecipe,
  deleteRecipe,
  reportFailure,
  saveRecipe,
} from "./api";
import { closeDialog } from "./closeDialog";
import { FoodDialog } from "./FoodDialog";

function foodPer100(db: FoodDb, fdcId: string): Nutrients | null {
  const food = db.foods.find((entry) => String(entry.id) === fdcId);
  return food ? nutrientsFor(food, 100) : null;
}

function RecipeEditor({
  uid,
  db,
  recipe,
  onClose,
}: {
  uid: string;
  db: FoodDb;
  recipe: Recipe;
  onClose: () => void;
}) {
  const [name, setName] = useState(recipe.name);
  const [servings, setServings] = useState(String(recipe.servings));
  const [cooked, setCooked] = useState(
    recipe.cookedWeightG === undefined ? "" : String(recipe.cookedWeightG),
  );
  const [grams, setGrams] = useState(
    recipe.ingredients.map((item) => String(item.grams)),
  );
  const [removed, setRemoved] = useState<number[]>([]);
  const [error, setError] = useState("");

  function save(button: HTMLElement) {
    try {
      const kept = recipe.ingredients
        .map((item, index) => ({ item, grams: Number(grams[index]), index }))
        .filter(({ index }) => !removed.includes(index));
      const lookups = kept.map(({ item, grams: amount }) => {
        const per100 = item.per100 ?? foodPer100(db, item.fdcId);
        if (!per100)
          throw new Error(`${item.name} is no longer in the food list.`);
        return { per100, item, amount };
      });
      const cookedWeightG = cooked.trim() === "" ? undefined : Number(cooked);
      const { per100g } = recipeNutrients(
        lookups.map(({ per100, amount }) => ({ per100, grams: amount })),
        Number(servings),
        cookedWeightG,
      );
      const updated = {
        id: recipe.id,
        name,
        ingredients: lookups.map(({ item, amount }) => ({
          ...item,
          grams: amount,
        })),
        cookedWeightG,
        servings: Number(servings),
        per100g,
      };
      checkRecipe(updated);
      reportFailure(saveRecipe(uid, updated));
      closeDialog(button);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save.");
    }
  }

  return (
    <FoodDialog label={`Edit recipe ${recipe.name}`} onClose={onClose}>
      <h2>Edit recipe</h2>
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
      <ul className="foodDrafts">
        {recipe.ingredients.map((item, index) =>
          removed.includes(index) ? null : (
            <li key={`${item.fdcId}-${index}`} className="foodDraft">
              <strong>{item.name}</strong>
              <div className="foodPair">
                <label>
                  Grams
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    aria-label={`Grams of ${item.name}`}
                    value={grams[index]}
                    onChange={(event) =>
                      setGrams(
                        grams.map((value, i) =>
                          i === index ? event.target.value : value,
                        ),
                      )
                    }
                  />
                </label>
                <button
                  type="button"
                  className="secondary"
                  disabled={recipe.ingredients.length - removed.length < 2}
                  onClick={() => setRemoved([...removed, index])}
                >
                  Remove
                </button>
              </div>
            </li>
          ),
        )}
      </ul>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="foodActions">
        <button type="button" onClick={(event) => save(event.currentTarget)}>
          Save recipe
        </button>
        <button
          type="button"
          className="secondary"
          onClick={(event) => closeDialog(event.currentTarget)}
        >
          Cancel
        </button>
      </div>
    </FoodDialog>
  );
}

function RecipeRow({
  uid,
  db,
  recipe,
  meal,
  date,
  onLogged,
}: {
  uid: string;
  db: FoodDb | undefined;
  recipe: Recipe;
  meal: Meal;
  date: string;
  onLogged: () => void;
}) {
  const [amount, setAmount] = useState("1");
  const [byServings, setByServings] = useState(true);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const servingG = recipeWeightG(recipe) / recipe.servings;
  const perServingKcal = (recipe.per100g.kcal ?? 0) * (servingG / 100);

  function log() {
    const result = recipeLog(recipe, Number(amount), byServings);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    const entry = {
      date,
      meal,
      name: recipe.name,
      source: "recipe" as const,
      ref: recipe.id,
      ...result,
    };
    try {
      checkEntry(entry);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not log.");
      return;
    }
    reportFailure(addFoodEntry(uid, entry));
    onLogged();
  }

  return (
    <li className="foodDraft">
      <div className="foodDraftHead">
        <div>
          <strong>{recipe.name}</strong>
          <small>
            {recipe.servings} {recipe.servings === 1 ? "serving" : "servings"} ·{" "}
            {Math.round(servingG)} g and {Math.round(perServingKcal)} kcal each
          </small>
        </div>
      </div>
      <div className="foodPair">
        <label>
          Amount
          <input
            type="number"
            inputMode="decimal"
            min={0}
            aria-label={`Amount of ${recipe.name}`}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <label>
          Measured in
          <select
            aria-label={`Unit for ${recipe.name}`}
            value={byServings ? "servings" : "grams"}
            onChange={(event) =>
              setByServings(event.target.value === "servings")
            }
          >
            <option value="servings">Servings</option>
            <option value="grams">Grams of cooked dish</option>
          </select>
        </label>
      </div>
      {error && <p className="foodProblem">{error}</p>}
      <div className="foodActions">
        <button type="button" aria-label={`Log ${recipe.name}`} onClick={log}>
          Log
        </button>
        <button
          type="button"
          className="secondary"
          disabled={!db}
          aria-label={`Edit recipe ${recipe.name}`}
          onClick={() => setEditing(true)}
        >
          Edit
        </button>
        {confirming ? (
          <button
            type="button"
            className="danger"
            autoFocus
            aria-label={`Confirm delete ${recipe.name}`}
            onClick={() => reportFailure(deleteRecipe(uid, recipe.id))}
          >
            Confirm delete
          </button>
        ) : (
          <button
            type="button"
            className="secondary"
            aria-label={`Delete recipe ${recipe.name}`}
            onClick={() => setConfirming(true)}
          >
            Delete
          </button>
        )}
      </div>
      {editing && db && (
        <RecipeEditor
          uid={uid}
          db={db}
          recipe={recipe}
          onClose={() => setEditing(false)}
        />
      )}
    </li>
  );
}

export function RecipesPanel({
  uid,
  db,
  meal,
  date,
  onLogged,
}: {
  uid: string;
  db: FoodDb | undefined;
  meal: Meal;
  date: string;
  onLogged: () => void;
}) {
  const { rows, loading, error } = useRows<Recipe>(`users/${uid}/recipes`);
  const sorted = [...rows].sort((a, b) => a.name.localeCompare(b.name));
  if (error)
    return (
      <p role="alert" className="error">
        Could not load recipes: {error}
      </p>
    );
  if (loading) return <p role="status">Loading recipes…</p>;
  if (!sorted.length)
    return (
      <p>No recipes yet. Read or search a meal, then choose Save as recipe.</p>
    );
  return (
    <ul className="foodDrafts">
      {sorted.map((recipe) => (
        <RecipeRow
          key={recipe.id}
          uid={uid}
          db={db}
          recipe={recipe}
          meal={meal}
          date={date}
          onLogged={onLogged}
        />
      ))}
    </ul>
  );
}
