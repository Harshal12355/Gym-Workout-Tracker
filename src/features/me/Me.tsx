import { Link } from "react-router-dom";
import { Calculator, ChevronRight, LogOut, Settings } from "lucide-react";

export function Me({
  name,
  signingOut,
  onSignOut,
}: {
  name: string;
  signingOut: boolean;
  onSignOut: () => void;
}) {
  return (
    <>
      <h1>Me</h1>
      <p>{name}</p>
      <nav className="meList" aria-label="Account">
        <Link to="/settings">
          <Settings size={20} />
          Settings
          <ChevronRight size={18} />
        </Link>
        <Link to="/tools">
          <Calculator size={20} />
          Tools
          <ChevronRight size={18} />
        </Link>
      </nav>
      <button
        type="button"
        className="secondary signOut"
        disabled={signingOut}
        onClick={onSignOut}
      >
        <LogOut size={16} />
        {signingOut ? "Saving & signing out…" : "Sign out"}
      </button>
    </>
  );
}
