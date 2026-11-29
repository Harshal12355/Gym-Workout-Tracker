import { useDeferredValue, useState } from "react";
import { searchFoods, type Food, type FoodDb } from "../../domain/foodDb";

/** Search box and result list over the USDA dataset. */
export function FoodSearch({
  db,
  label = "Search foods",
  onPick,
}: {
  db: FoodDb;
  label?: string;
  onPick: (food: Food) => void;
}) {
  const [text, setText] = useState("");
  const query = useDeferredValue(text);
  const results = searchFoods(db, query, 25);
  return (
    <div className="foodSearch">
      <label>
        {label}
        <input
          type="search"
          value={text}
          placeholder="Chicken breast, oats, olive oil…"
          autoComplete="off"
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      {query.trim() !== "" && results.length === 0 && (
        <p>No foods match “{query.trim()}”. Try a simpler word.</p>
      )}
      {results.length > 0 && (
        <ul className="foodResults">
          {results.map((food) => (
            <li key={food.id}>
              <button
                type="button"
                className="secondary"
                onClick={() => onPick(food)}
              >
                <span className="entryName">
                  {food.name}
                  <small>{food.category}</small>
                </span>
                <span className="entryKcal">
                  {food.n[0] == null ? "—" : Math.round(food.n[0])} kcal/100 g
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
