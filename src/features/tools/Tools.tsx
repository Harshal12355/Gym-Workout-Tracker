import { useState } from "react";
import {
  defaultBar,
  defaultPlates,
  estimateOneRepMax,
  loadBar,
  type BarLoad,
} from "../../domain/calculators";
import type { Unit } from "../../domain/workout";

type Attempt<T> = { value: T } | { error: string };

function toUnit(value: string): Unit {
  return value === "lb" ? "lb" : "kg";
}

function attempt<T>(run: () => T): Attempt<T> {
  try {
    return { value: run() };
  } catch (cause) {
    return {
      error: cause instanceof Error ? cause.message : "Check these values.",
    };
  }
}

export function Tools() {
  const [plateUnit, setPlateUnit] = useState<Unit>("kg");
  const [bar, setBar] = useState(String(defaultBar.kg));
  const [target, setTarget] = useState("");
  const [enabled, setEnabled] = useState<number[]>(defaultPlates.kg);
  const [liftUnit, setLiftUnit] = useState<Unit>("kg");
  const [lifted, setLifted] = useState("");
  const [reps, setReps] = useState("");

  function changePlateUnit(unit: Unit) {
    setPlateUnit(unit);
    setBar(String(defaultBar[unit]));
    setEnabled(defaultPlates[unit]);
  }

  function togglePlate(plate: number, checked: boolean) {
    setEnabled((current) =>
      checked
        ? [...current, plate]
        : current.filter((value) => value !== plate),
    );
  }

  const plateResult = target.trim()
    ? attempt<BarLoad>(() => loadBar(Number(bar), Number(target), enabled))
    : undefined;
  const oneRepMax =
    lifted.trim() && reps.trim()
      ? attempt(() => estimateOneRepMax(Number(lifted), Number(reps)))
      : undefined;

  return (
    <>
      <h1>Tools</h1>
      <p>Load a bar and estimate a one-rep max from a set.</p>
      <section className="toolSection">
        <h2>Plate calculator</h2>
        <div className="toolFields">
          <label>
            Plate unit
            <select
              value={plateUnit}
              onChange={(event) => changePlateUnit(toUnit(event.target.value))}
            >
              <option value="kg">kg</option>
              <option value="lb">lb</option>
            </select>
          </label>
          <div className="toolGrid">
            <label>
              Bar weight
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={bar}
                onChange={(event) => setBar(event.target.value)}
              />
            </label>
            <label>
              Target weight
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={target}
                onChange={(event) => setTarget(event.target.value)}
              />
            </label>
          </div>
          <fieldset className="plateChoices">
            <legend>Available plates</legend>
            <div className="plateOptions">
              {defaultPlates[plateUnit].map((plate) => (
                <label key={plate}>
                  <input
                    type="checkbox"
                    checked={enabled.includes(plate)}
                    onChange={(event) =>
                      togglePlate(plate, event.target.checked)
                    }
                  />
                  {`${plate} ${plateUnit}`}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        {plateResult &&
          ("error" in plateResult ? (
            <p role="alert" className="error">
              {plateResult.error}
            </p>
          ) : (
            <>
              <ul aria-label="Plates per side" className="plateList">
                {plateResult.value.perSide.length ? (
                  plateResult.value.perSide.map(({ plate, count }) => (
                    <li key={plate}>{`${count} × ${plate} ${plateUnit}`}</li>
                  ))
                ) : (
                  <li>No plates</li>
                )}
              </ul>
              <p role="status">
                {plateResult.value.exact
                  ? `Loaded: ${plateResult.value.loaded} ${plateUnit}`
                  : `Closest without going over: ${plateResult.value.loaded} ${plateUnit}`}
              </p>
            </>
          ))}
      </section>
      <section className="toolSection">
        <h2>Estimated 1RM</h2>
        <div className="toolFields">
          <label>
            1RM unit
            <select
              value={liftUnit}
              onChange={(event) => setLiftUnit(toUnit(event.target.value))}
            >
              <option value="kg">kg</option>
              <option value="lb">lb</option>
            </select>
          </label>
          <div className="toolGrid">
            <label>
              Lifted weight
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={lifted}
                onChange={(event) => setLifted(event.target.value)}
              />
            </label>
            <label>
              Repetitions
              <input
                type="number"
                inputMode="numeric"
                step="1"
                value={reps}
                onChange={(event) => setReps(event.target.value)}
              />
            </label>
          </div>
        </div>
        {oneRepMax &&
          ("error" in oneRepMax ? (
            <p role="alert" className="error">
              {oneRepMax.error}
            </p>
          ) : (
            <>
              <p>{`Estimated 1RM: ${Math.round(oneRepMax.value * 10) / 10} ${liftUnit}`}</p>
              {Number(reps) > 12 && (
                <p className="hint">
                  Estimates above 12 reps are less reliable.
                </p>
              )}
            </>
          ))}
      </section>
    </>
  );
}
