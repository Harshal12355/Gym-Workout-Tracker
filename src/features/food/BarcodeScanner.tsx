import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { newDraftItem, type DraftItem } from "../../domain/foodLog";
import {
  foodFromProduct,
  isValidBarcode,
  lookupBarcode,
  type OffProduct,
} from "../../domain/openFoodFacts";
import { FoodDialog } from "./FoodDialog";

// BarcodeDetector is not in TypeScript's DOM types yet.
interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
interface DetectorConstructor {
  new (options: { formats: string[] }): Detector;
}
const scanFormats = ["ean_13", "ean_8", "upc_a", "upc_e"];
const pollMs = 200;

const unsupported =
  "This browser cannot scan barcodes. Type the number instead.";

function detectorClass(): DetectorConstructor | undefined {
  return (window as { BarcodeDetector?: DetectorConstructor }).BarcodeDetector;
}

/** Camera preview that reports the first valid barcode, plus a field to type one. */
function ScanDialogBody({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState(() =>
    detectorClass() && "mediaDevices" in navigator ? "" : unsupported,
  );
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState("");

  useEffect(() => {
    const Detector = detectorClass();
    if (!Detector || !("mediaDevices" in navigator)) return;
    let detector: Detector | undefined;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;
    let scanning = false;

    async function scan() {
      if (scanning || !detector || !video.current) return;
      scanning = true;
      try {
        const found = (await detector.detect(video.current)).find((code) =>
          isValidBarcode(code.rawValue),
        );
        if (found && !stopped) onCode(found.rawValue);
      } catch {
        // A frame that cannot be read is skipped; the next poll tries again.
      } finally {
        scanning = false;
      }
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then(async (opened) => {
        if (stopped) {
          opened.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = opened;
        // Throws when this browser lacks one of the formats; the catch below reports it.
        detector = new Detector({ formats: scanFormats });
        if (video.current) {
          video.current.srcObject = opened;
          await video.current.play();
        }
        timer = setInterval(() => void scan(), pollMs);
      })
      .catch(() => {
        stream?.getTracks().forEach((track) => track.stop());
        if (!stopped)
          setProblem(
            "The camera is not available or was blocked. Type the number instead.",
          );
      });

    return () => {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [onCode]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const code = typed.replace(/\s/g, "");
    if (isValidBarcode(code)) onCode(code);
    else setTypedError("Enter the 8 to 14 digits printed under the barcode.");
  }

  return (
    <div className="foodScan">
      <h2>Scan barcode</h2>
      {!problem && (
        <video ref={video} className="foodScanVideo" muted playsInline />
      )}
      {problem ? (
        <p role="status">{problem}</p>
      ) : (
        <p>Point the camera at a barcode.</p>
      )}
      <form onSubmit={submit}>
        <label>
          Barcode number
          <input
            inputMode="numeric"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
        {typedError && (
          <p role="alert" className="error">
            {typedError}
          </p>
        )}
        <button type="submit">Look up</button>
      </form>
    </div>
  );
}

type Lookup =
  | { state: "idle" }
  | { state: "loading"; code: string }
  | { state: "missing"; code: string }
  | { state: "failed"; message: string }
  | { state: "found"; product: OffProduct };

const grams = (value: number | null | undefined) =>
  typeof value === "number" ? Math.round(value) : "—";

/** The Scan mode of Add food: opens the scanner, looks the barcode up and hands the product to the confirm list. */
export function BarcodePanel({ onAdd }: { onAdd: (item: DraftItem) => void }) {
  const [open, setOpen] = useState(false);
  const [lookup, setLookup] = useState<Lookup>({ state: "idle" });

  const search = useCallback(async (code: string) => {
    setOpen(false);
    setLookup({ state: "loading", code });
    try {
      const product = await lookupBarcode(code);
      setLookup(
        product ? { state: "found", product } : { state: "missing", code },
      );
    } catch (cause) {
      setLookup({
        state: "failed",
        message:
          cause instanceof Error
            ? `${cause.message} Check your connection and try again.`
            : "Could not look that up.",
      });
    }
  }, []);

  const onCode = useCallback((code: string) => void search(code), [search]);

  function add(product: OffProduct) {
    const food = foodFromProduct(product);
    const item = newDraftItem(food, product.name);
    item.barcode = product.code;
    if (product.servingGrams) item.portion = 0;
    else item.gramsText = "100";
    onAdd(item);
    setLookup({ state: "idle" });
  }

  return (
    <div className="foodRead">
      <button type="button" onClick={() => setOpen(true)}>
        Scan barcode
      </button>
      {open && (
        <FoodDialog label="Scan barcode" onClose={() => setOpen(false)}>
          <ScanDialogBody onCode={onCode} />
        </FoodDialog>
      )}
      {lookup.state === "loading" && (
        <p role="status">Looking up {lookup.code}…</p>
      )}
      {lookup.state === "missing" && (
        <p role="status">
          Not in Open Food Facts yet ({lookup.code}). Use Quick add below.
        </p>
      )}
      {lookup.state === "failed" && (
        <p role="alert" className="error">
          {lookup.message}
        </p>
      )}
      {lookup.state === "found" && (
        <div className="foodScanResult">
          <strong>{lookup.product.name}</strong>
          {lookup.product.brand && <small>{lookup.product.brand}</small>}
          <p>
            Per 100 g: {grams(lookup.product.per100g.kcal)} kcal · P{" "}
            {grams(lookup.product.per100g.protein_g)} g · C{" "}
            {grams(lookup.product.per100g.carbs_g)} g · F{" "}
            {grams(lookup.product.per100g.fat_g)} g
          </p>
          <button type="button" onClick={() => add(lookup.product)}>
            Add
          </button>
        </div>
      )}
      <p className="hint">
        Data:{" "}
        <a
          href="https://world.openfoodfacts.org"
          target="_blank"
          rel="noreferrer"
        >
          Open Food Facts
        </a>{" "}
        (ODbL)
      </p>
    </div>
  );
}
