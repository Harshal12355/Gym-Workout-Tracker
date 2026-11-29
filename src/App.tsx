import { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import {
  Activity,
  Calculator,
  Dumbbell,
  History as HistoryIcon,
  LogOut,
  Settings as SettingsIcon,
  Trophy,
} from "lucide-react";
import { auth, emulatorMode, signOutAndClear } from "./lib/firebase";
import { Login } from "./features/auth/Login";
import { Routines } from "./features/routines/Routines";
import { RoutineEditor } from "./features/routines/RoutineEditor";
import { Workout } from "./features/session/Workout";
import { History } from "./features/history/History";
import { Records } from "./features/records/Records";
import { ExerciseDetail } from "./features/catalog/ExerciseDetail";
import { Frequency } from "./features/frequency/Frequency";
import { Tools } from "./features/tools/Tools";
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
  return (
    <BrowserRouter>
      <div className={styles.shell}>
        <aside className={styles.sidebar}>
          <NavLink className={styles.brand} to="/">
            <Dumbbell size={26} />
            <span>
              Workout
              <br />
              <strong>journal</strong>
            </span>
          </NavLink>
          <nav aria-label="Main navigation">
            <NavLink to="/" end>
              <Dumbbell size={19} />
              Routines
            </NavLink>
            <NavLink to="/history">
              <HistoryIcon size={19} />
              History
            </NavLink>
            <NavLink to="/records">
              <Trophy size={19} />
              Records
            </NavLink>
            <NavLink to="/frequency">
              <Activity size={19} />
              Muscles
            </NavLink>
            <NavLink to="/tools">
              <Calculator size={19} />
              Tools
            </NavLink>
            <NavLink to="/settings">
              <SettingsIcon size={19} />
              Settings
            </NavLink>
          </nav>
          <div className={styles.account}>
            <span>
              {user.displayName ??
                user.email ??
                user.phoneNumber ??
                "Your account"}
            </span>
            <button
              className="textButton"
              disabled={signingOut}
              onClick={() => void logout()}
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
            <span>
              {emulatorMode ? "Local emulators" : "Your workout space"}
            </span>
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
                <Route path="/" element={<Routines uid={user.uid} />} />
                <Route
                  path="/routines/new"
                  element={<RoutineEditor uid={user.uid} />}
                />
                <Route
                  path="/routines/:id/edit"
                  element={<RoutineEditor uid={user.uid} />}
                />
                <Route
                  path="/session/:id"
                  element={<Workout uid={user.uid} />}
                />
                <Route path="/history" element={<History uid={user.uid} />} />
                <Route path="/records" element={<Records uid={user.uid} />} />
                <Route
                  path="/exercise/:catalogId"
                  element={<ExerciseDetail uid={user.uid} />}
                />
                <Route
                  path="/frequency"
                  element={<Frequency uid={user.uid} />}
                />
                <Route path="/tools" element={<Tools />} />
                <Route path="/settings" element={<Settings uid={user.uid} />} />
                <Route
                  path="*"
                  element={
                    <p>
                      Page not found. Choose Routines to return to your
                      workouts.
                    </p>
                  }
                />
              </Routes>
            </fieldset>
          </main>
        </div>
      </div>
    </BrowserRouter>
  );
}
