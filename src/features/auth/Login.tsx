import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  RecaptchaVerifier,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  type ConfirmationResult,
} from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { Dumbbell, ArrowRight } from "lucide-react";
import { auth, emulatorMode } from "../../lib/firebase";
const credentialCodes = new Set([
  "auth/invalid-credential",
  "auth/wrong-password",
  "auth/user-not-found",
]);
const authMessages: Record<string, string> = {
  "auth/email-already-in-use": "An account with this email already exists.",
  "auth/weak-password": "Use a password with at least 8 characters.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/too-many-requests": "Too many attempts. Wait a moment and try again.",
  "auth/invalid-phone-number":
    "Enter the number with its country code, e.g. +1 215 555 0100.",
  "auth/invalid-verification-code": "That code is not correct.",
  "auth/code-expired": "That code expired. Use a different number to resend.",
  "auth/network-request-failed":
    "Network problem. Check your connection and try again.",
  "auth/operation-not-allowed": "This sign-in method is not enabled yet.",
  "auth/configuration-not-found": "This sign-in method is not enabled yet.",
  "auth/captcha-check-failed": "Verification failed. Try again.",
  "auth/quota-exceeded": "Too many codes sent today. Try again later.",
};

// An empty string means the user cancelled, so nothing is shown.
function describeError(cause: unknown): string {
  if (cause instanceof FirebaseError) {
    if (cause.code === "auth/popup-closed-by-user") return "";
    if (credentialCodes.has(cause.code))
      return "Email or password is incorrect.";
    return (
      authMessages[cause.code] ??
      "Sign-in failed. Check your connection and try again."
    );
  }
  return cause instanceof Error ? cause.message : "Sign-in failed. Try again.";
}

type Area = "email" | "phone" | "page";

export function Login() {
  const [trusted, setTrusted] = useState(
    localStorage.getItem("gym.trusted") === "yes",
  );
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ area: Area; text: string }>();
  const [status, setStatus] = useState("");
  const [signUp, setSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [confirmation, setConfirmation] = useState<ConfirmationResult>();
  const verifierContainer = useRef<HTMLDivElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const verifier = useRef<RecaptchaVerifier>(undefined);
  useEffect(() => () => clearVerifier(), []);
  useEffect(() => {
    if (confirmation) codeInput.current?.focus();
  }, [confirmation]);
  function clearVerifier() {
    verifier.current?.clear();
    verifier.current = undefined;
  }
  // Firestore picks its cache from this flag, so it must be saved before any sign-in starts.
  async function run(area: Area, action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    setStatus("");
    localStorage.setItem("gym.trusted", trusted ? "yes" : "no");
    try {
      await action();
    } catch (cause) {
      const text = describeError(cause);
      if (text) setError({ area, text });
    } finally {
      setBusy(false);
    }
  }
  function submitEmail(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    void run("email", async () => {
      if (signUp) {
        if (password.length < 8)
          throw new Error("Use a password with at least 8 characters.");
        await createUserWithEmailAndPassword(auth, address, password);
      } else {
        await signInWithEmailAndPassword(auth, address, password);
      }
    });
  }
  function resetPassword() {
    const address = email.trim();
    void run("email", async () => {
      if (!address) throw new Error("Enter your email first.");
      try {
        await sendPasswordResetEmail(auth, address);
      } catch (cause) {
        // Hide whether the account exists.
        if (!(
          cause instanceof FirebaseError && cause.code === "auth/user-not-found"
        ))
          throw cause;
      }
      setStatus(
        `If an account exists for ${address}, a reset link is on its way.`,
      );
    });
  }
  function sendCode(event: FormEvent) {
    event.preventDefault();
    void run("phone", async () => {
      const container = verifierContainer.current;
      if (!container) throw new Error("Phone sign-in is not ready. Try again.");
      try {
        verifier.current ??= new RecaptchaVerifier(auth, container, {
          size: "invisible",
        });
        setConfirmation(
          await signInWithPhoneNumber(auth, phone.trim(), verifier.current),
        );
      } catch (cause) {
        clearVerifier();
        throw cause;
      }
    });
  }
  function verifyCode(event: FormEvent) {
    event.preventDefault();
    void run("phone", async () => {
      await confirmation?.confirm(code.trim());
    });
  }
  function changeNumber() {
    clearVerifier();
    setConfirmation(undefined);
    setCode("");
    setError(undefined);
  }
  async function login(local: boolean) {
    await run("page", async () => {
      const provider = new GoogleAuthProvider();
      if (local && emulatorMode) {
        if (!/^[a-zA-Z0-9-]{1,64}$/.test(name))
          throw new Error(
            "Use 1–64 letters, numbers or hyphens for a local test name.",
          );
        await signInWithCredential(
          auth,
          GoogleAuthProvider.credential(
            JSON.stringify({
              sub: name,
              email: `${name}@example.test`,
              email_verified: true,
              name,
            }),
          ),
        );
      } else {
        await signInWithPopup(auth, provider);
      }
    });
  }
  function fail(area: Area) {
    return error?.area === area ? (
      <p role="alert" className="error">
        {error.text}
      </p>
    ) : null;
  }
  return (
    <main className="login">
      <div className="brand">
        <Dumbbell size={26} /> Workout journal
      </div>
      <h1>
        Make every
        <br />
        set count.
      </h1>
      <p>
        Your routines, your pace.
        <br />A simple place to keep getting stronger.
      </p>
      <label className="check">
        <input
          type="checkbox"
          checked={trusted}
          onChange={(event) => setTrusted(event.target.checked)}
        />
        Keep workouts on this trusted device
      </label>
      <p className="hint">
        Enables offline recovery. Leave unchecked on a shared device.
      </p>
      <button disabled={busy} onClick={() => void login(false)}>
        Continue with Google <ArrowRight size={18} />
      </button>
      <div className="divider">or</div>
      <details className="method">
        <summary>Email</summary>
        <form onSubmit={submitEmail}>
          <label>
            Email
            <input
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete={signUp ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <button type="submit" disabled={busy}>
            {signUp ? "Create account" : "Sign in with email"}
          </button>
          <div className="methodLinks">
            <button
              type="button"
              className="textButton"
              disabled={busy}
              onClick={() => setSignUp(!signUp)}
            >
              {signUp ? "I already have an account" : "Create an account"}
            </button>
            <button
              type="button"
              className="textButton"
              disabled={busy}
              onClick={resetPassword}
            >
              Forgot password?
            </button>
          </div>
        </form>
        {status && <p role="status">{status}</p>}
        {fail("email")}
      </details>
      <details className="method">
        <summary>Phone</summary>
        {confirmation ? (
          <form onSubmit={verifyCode}>
            <label>
              Verification code
              <input
                ref={codeInput}
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                required
              />
            </label>
            <button type="submit" disabled={busy}>
              Verify code
            </button>
            <button
              type="button"
              className="textButton"
              disabled={busy}
              onClick={changeNumber}
            >
              Use a different number
            </button>
          </form>
        ) : (
          <form onSubmit={sendCode}>
            <label>
              Phone number
              <input
                type="tel"
                autoComplete="tel"
                aria-describedby="phoneHint"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                required
              />
            </label>
            <p className="hint" id="phoneHint">
              Include the country code, e.g. +1 215 555 0100
            </p>
            <button type="submit" disabled={busy}>
              Send code
            </button>
          </form>
        )}
        <div ref={verifierContainer} />
        {fail("phone")}
      </details>
      {emulatorMode && (
        <section className="localAccount">
          <h2>Local test environment</h2>
          <p className="hint">
            Uses Firebase emulators. No real Google account is needed.
          </p>
          <label>
            Local test name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
              maxLength={64}
            />
          </label>
          <button
            className="secondary"
            disabled={busy || !name.trim()}
            onClick={() => void login(true)}
          >
            Enter local test account
          </button>
        </section>
      )}
      {fail("page")}
    </main>
  );
}
