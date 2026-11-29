import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  dedupeRecent,
  newDraftItem,
  type DraftItem,
} from "../../domain/foodLog";
import {
  dateKey,
  isDateKey,
  meals,
  type FoodEntry,
  type Meal,
  type Nutrients,
} from "../../domain/nutrition";
import { addFoodEntry, reportFailure, useRecentEntries } from "./api";
import { BarcodePanel } from "./BarcodeScanner";
import { ConfirmList } from "./ConfirmList";
import { FoodSearch } from "./FoodSearch";
import { mealNames } from "./mealNames";
import { readMeal } from "./readMeal";
import { RecipesPanel } from "./RecipesPanel";
import { useFoodDb } from "./useFoodDb";
import "./food.css";

type Mode = "type" | "search" | "scan" | "recipes";
const modeNames: Record<Mode, string> = {
  type: "Type a meal",
  search: "Search",
  scan: "Scan",
  recipes: "Recipes",
};

function defaultMeal(now: Date): Meal {
  const hour = now.getHours();
  return hour < 11
    ? "breakfast"
    : hour < 16
      ? "lunch"
      : hour < 21
        ? "dinner"
        : "snack";
}

function MealReader({
  db,
  onRead,
}: {
  db: NonNullable<ReturnType<typeof useFoodDb>["db"]>;
  onRead: (items: DraftItem[]) => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");

  async function read() {
    setBusy(true);
    setNote("");
    setProblem("");
    try {
      const reading = await readMeal(text, db);
      if (reading.items.length) {
        onRead(reading.items);
        setText("");
        setNote(reading.note);
      } else {
        setProblem(
          "No foods found in that text. Try listing them with amounts.",
        );
      }
    } catch (cause) {
      setProblem(
        cause instanceof Error
          ? `Could not read that meal: ${cause.message}`
          : "Could not read that meal.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="foodRead">
      <label>
        What did you eat?
        <textarea
          rows={4}
          maxLength={1000}
          value={text}
          placeholder="200 g chicken breast, 150 g cooked rice, 10 g olive oil"
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <button
        type="button"
        disabled={busy || text.trim() === ""}
        onClick={() => void read()}
      >
        Read meal
      </button>
      {busy && <p role="status">Reading your meal…</p>}
      {note && (
        <p role="status" className="hint">
          {note}
        </p>
      )}
      {problem && (
        <p role="alert" className="error">
          {problem}
        </p>
      )}
    </div>
  );
}

function QuickAdd({
  uid,
  meal,
  date,
  onLogged,
}: {
  uid: string;
  meal: Meal;
  date: string;
  onLogged: () => void;
}) {
  const [name, setName] = useState("");
  const [kcal, setKcal] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [error, setError] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    const energy = Number(kcal);
    if (kcal.trim() === "" || !(energy >= 0 && energy <= 10000)) {
      setError("Enter calories from 0 to 10000.");
      return;
    }
    const nutrients: Nutrients = { kcal: energy };
    for (const [key, text] of [
      ["protein_g", protein],
      ["carbs_g", carbs],
      ["fat_g", fat],
    ] as const) {
      if (text.trim() === "") continue;
      const value = Number(text);
      if (!(value >= 0 && value <= 2000)) {
        setError("Protein, carbs and fat are 0 to 2000 g.");
        return;
      }
      nutrients[key] = value;
    }
    reportFailure(
      addFoodEntry(uid, {
        date,
        meal,
        name: name.trim() || "Quick add",
        source: "quick",
        ref: "",
        grams: 0,
        nutrients,
      }),
    );
    onLogged();
  }

  return (
    <details className="foodCard foodQuick">
      <summary>Quick add</summary>
      <form onSubmit={submit}>
        <label>
          Name (optional)
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          Calories (kcal)
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={kcal}
            onChange={(event) => setKcal(event.target.value)}
          />
        </label>
        <div className="foodTriple">
          <label>
            Protein (g)
            <input
              type="number"
              inputMode="decimal"
              min={0}
              value={protein}
              onChange={(event) => setProtein(event.target.value)}
            />
          </label>
          <label>
            Carbs (g)
            <input
              type="number"
              inputMode="decimal"
              min={0}
              value={carbs}
              onChange={(event) => setCarbs(event.target.value)}
            />
          </label>
          <label>
            Fat (g)
            <input
              type="number"
              inputMode="decimal"
              min={0}
              value={fat}
              onChange={(event) => setFat(event.target.value)}
            />
          </label>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button type="submit">Add</button>
      </form>
    </details>
  );
}

function Recent({
  uid,
  meal,
  date,
  onLogged,
}: {
  uid: string;
  meal: Meal;
  date: string;
  onLogged: () => void;
}) {
  const unique = dedupeRecent(useRecentEntries(uid));
  if (!unique.length) return null;

  function again(entry: FoodEntry) {
    // addFoodEntry replaces the id and time, so the copy is a new entry.
    reportFailure(addFoodEntry(uid, { ...entry, date, meal }));
    onLogged();
  }

  return (
    <section className="foodCard" aria-label="Recent foods">
      <h2>Recent</h2>
      <ul className="foodResults">
        {unique.map((entry) => (
          <li key={entry.id}>
            <button
              type="button"
              className="secondary"
              aria-label={`Log ${entry.name} again`}
              onClick={() => again(entry)}
            >
              <span className="entryName">
                {entry.name}
                <small>
                  {entry.source === "quick"
                    ? "Quick add"
                    : `${Math.round(entry.grams)} g`}
                </small>
              </span>
              <span className="entryKcal">
                {Math.round(entry.nutrients.kcal ?? 0)} kcal
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function FoodLog({ uid }: { uid: string }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requestedDate = params.get("date");
  const date = isDateKey(requestedDate) ? requestedDate : dateKey(new Date());
  const requestedMeal = params.get("meal");
  const [meal, setMeal] = useState<Meal>(
    (meals as readonly string[]).includes(requestedMeal ?? "")
      ? (requestedMeal as Meal)
      : defaultMeal(new Date()),
  );
  const [mode, setMode] = useState<Mode>("type");
  const [items, setItems] = useState<DraftItem[]>([]);
  const { db, error, retry } = useFoodDb();
  const done = () => navigate(`/food?date=${date}`);

  return (
    <>
      <Link className="back" to={`/food?date=${date}`}>
        ← Food
      </Link>
      <h1>Add food</h1>
      <label className="foodMealPick">
        Add to
        <select
          value={meal}
          onChange={(event) => setMeal(event.target.value as Meal)}
        >
          {meals.map((value) => (
            <option key={value} value={value}>
              {mealNames[value]}
            </option>
          ))}
        </select>
      </label>
      <div className="segmented" role="group" aria-label="How to add">
        {(Object.keys(modeNames) as Mode[]).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
          >
            {modeNames[value]}
          </button>
        ))}
      </div>
      {!db && !error && <p role="status">Loading the food list…</p>}
      {error && (
        <div>
          <p role="alert" className="error">
            {error}
          </p>
          <button type="button" className="secondary" onClick={retry}>
            Try again
          </button>
        </div>
      )}
      {db && mode === "type" && (
        <MealReader
          db={db}
          onRead={(read) => setItems((previous) => [...previous, ...read])}
        />
      )}
      {db && mode === "search" && (
        <FoodSearch
          db={db}
          onPick={(food) =>
            setItems((previous) => [
              ...previous,
              { ...newDraftItem(food, food.name), gramsText: "100" },
            ])
          }
        />
      )}
      {mode === "scan" && (
        <BarcodePanel
          onAdd={(item) => setItems((previous) => [...previous, item])}
        />
      )}
      {mode === "recipes" && (
        <RecipesPanel
          uid={uid}
          db={db}
          meal={meal}
          date={date}
          onLogged={done}
        />
      )}
      {db && items.length > 0 && (
        <ConfirmList
          uid={uid}
          db={db}
          items={items}
          setItems={setItems}
          meal={meal}
          date={date}
          onLogged={done}
        />
      )}
      <QuickAdd uid={uid} meal={meal} date={date} onLogged={done} />
      <Recent uid={uid} meal={meal} date={date} onLogged={done} />
    </>
  );
}
