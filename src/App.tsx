import { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import {
  BarChart3,
  Dumbbell,
  LayoutGrid,
  LogOut,
  Pencil,
  Utensils,
  User as UserIcon,
} from "lucide-react";
import { loadFoodDb } from "./domain/foodDb";
import { auth, emulatorMode, signOutAndClear } from "./lib/firebase";
import { Login } from "./features/auth/Login";
import { Workouts } from "./features/plans/Workouts";
import { Routines } from "./features/routines/Routines";
import { ProgramPage } from "./features/plans/ProgramPage";
import { Exercises } from "./features/catalog/Exercises";
import { Progress } from "./features/progress/Progress";
import { Me } from "./features/me/Me";
import { RoutineEditor } from "./features/routines/RoutineEditor";
import { Workout } from "./features/session/Workout";
import { ExerciseDetail } from "./features/catalog/ExerciseDetail";
import { Tools } from "./features/tools/Tools";
import { Food } from "./features/food/Food";
import { FoodLog } from "./features/food/FoodLog";
import { FoodSetup } from "./features/food/FoodSetup";
import { Settings } from "./features/settings/Settings";
import { RecoveryPanel } from "./components/RecoveryPanel";
import styles from "./App.module.css";
export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined),
    [error, setError] = useState(""),
    [signingOut, setSigningOut] = useState(false);
  useEffect(() => onAuthStateChanged(auth, (value) => setUser(value)), []);
  useEffect(() => {
    const onError = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === "string")
        setError(event.detail);
    };
    window.addEventListener("workout-write-error", onError);
    return () => window.removeEventListener("workout-write-error", onError);
  }, []);
  if (user === undefined)
    return (
      <p role="status" className="loading">
        Opening your workout journal…
      </p>
    );
  if (!user) return <Login />;
  async function logout() {
    setSigningOut(true);
    setError("");
    try {
      await signOutAndClear();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not sign out. Reconnect and try again.",
      );
      setSigningOut(false);
    }
  }
  const name =
    user.displayName ?? user.email ?? user.phoneNumber ?? "Your account";
  return (
    <BrowserRouter>
      <Shell
        user={user}
        name={name}
        error={error}
        signingOut={signingOut}
        onSignOut={() => void logout()}
      />
    </BrowserRouter>
  );
}

const destinations = [
  {
    to: "/",
    label: "Training",
    Icon: Dumbbell,
    paths: ["/", "/plans"],
  },
  {
    to: "/custom",
    label: "Custom",
    Icon: Pencil,
    paths: ["/custom", "/routines", "/session"],
  },
  {
    to: "/food",
    label: "Food",
    Icon: Utensils,
    paths: ["/food"],
  },
  {
    to: "/exercises",
    label: "Exercises",
    Icon: LayoutGrid,
    paths: ["/exercises", "/exercise"],
  },
  {
    to: "/report",
    label: "Report",
    Icon: BarChart3,
    paths: ["/report", "/progress", "/history", "/records", "/frequency"],
  },
  {
    to: "/me",
    label: "Me",
    Icon: UserIcon,
    paths: ["/me", "/settings", "/tools"],
  },
];

function isIn(pathname: string, paths: string[]): boolean {
  return paths.some((path) =>
    path === "/" ? pathname === "/" : pathname.split("/")[1] === path.slice(1),
  );
}

function Shell({
  user,
  name,
  error,
  signingOut,
  onSignOut,
}: {
  user: User;
  name: string;
  error: string;
  signingOut: boolean;
  onSignOut: () => void;
}) {
  const { pathname } = useLocation();
  // Fetch the food list while idle so the service worker has it cached before the first offline meal.
  useEffect(() => {
    const warm = () => void loadFoodDb().catch(() => undefined);
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(warm);
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(warm, 2000);
    return () => window.clearTimeout(id);
  }, []);
  // Logging a set, editing a routine and adding food are full screen on phones, so the bottom bar steps aside.
  const logging =
    pathname.startsWith("/session/") ||
    pathname.startsWith("/routines/") ||
    pathname.startsWith("/food/log");
  return (
    <div className={`${styles.shell} ${logging ? styles.logging : ""}`}>
      <aside className={styles.sidebar}>
        <Link className={styles.brand} to="/">
          <Dumbbell size={26} />
          <span>
            Workout
            <br />
            <strong>journal</strong>
          </span>
        </Link>
        <nav aria-label="Main navigation">
          {destinations.map(({ to, label, Icon, paths }) => (
            <Link
              key={to}
              to={to}
              aria-current={isIn(pathname, paths) ? "page" : undefined}
            >
              <Icon size={22} />
              {label}
            </Link>
          ))}
        </nav>
        <div className={styles.account}>
          <span>{name}</span>
          <button
            className="textButton"
            disabled={signingOut}
            onClick={onSignOut}
          >
            <LogOut size={16} />
            {signingOut ? "Saving & signing out…" : "Sign out"}
          </button>
        </div>
      </aside>
      <div className={styles.workspace}>
        <header className={styles.header}>
          <span>
            {new Date().toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </span>
          <span>{emulatorMode ? "Local emulators" : "Your workout space"}</span>
        </header>
        <main className={styles.content} key={user.uid}>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <RecoveryPanel uid={user.uid} />
          <fieldset disabled={signingOut} className="workoutFields">
            <Routes>
              <Route path="/" element={<Workouts uid={user.uid} />} />
              <Route
                path="/custom"
                element={
                  <>
                    <h1 className="srOnly">Custom</h1>
                    <Routines uid={user.uid} />
                  </>
                }
              />
              <Route
                path="/plans/:programId"
                element={<ProgramPage uid={user.uid} />}
              />
              <Route
                path="/routines/new"
                element={<RoutineEditor uid={user.uid} />}
              />
              <Route
                path="/routines/:id/edit"
                element={<RoutineEditor uid={user.uid} />}
              />
              <Route path="/session/:id" element={<Workout uid={user.uid} />} />
              <Route path="/food" element={<Food uid={user.uid} />} />
              <Route
                path="/food/setup"
                element={<FoodSetup uid={user.uid} />}
              />
              <Route path="/food/log" element={<FoodLog uid={user.uid} />} />
              <Route path="/exercises" element={<Exercises uid={user.uid} />} />
              <Route
                path="/exercise/:catalogId"
                element={<ExerciseDetail uid={user.uid} />}
              />
              <Route
                path="/report"
                element={<Navigate to="/history" replace />}
              />
              <Route
                path="/progress"
                element={<Navigate to="/history" replace />}
              />
              <Route
                path="/history"
                element={<Progress uid={user.uid} tab="history" />}
              />
              <Route
                path="/records"
                element={<Progress uid={user.uid} tab="records" />}
              />
              <Route
                path="/frequency"
                element={<Progress uid={user.uid} tab="frequency" />}
              />
              <Route
                path="/report/nutrition"
                element={<Progress uid={user.uid} tab="nutrition" />}
              />
              <Route
                path="/report/body"
                element={<Progress uid={user.uid} tab="body" />}
              />
              <Route
                path="/me"
                element={
                  <Me
                    name={name}
                    signingOut={signingOut}
                    onSignOut={onSignOut}
                  />
                }
              />
              <Route path="/tools" element={<Tools />} />
              <Route path="/settings" element={<Settings uid={user.uid} />} />
              <Route
                path="*"
                element={
                  <p>
                    Page not found. Choose Training to return to your plans.
                  </p>
                }
              />
            </Routes>
          </fieldset>
        </main>
      </div>
    </div>
  );
}
