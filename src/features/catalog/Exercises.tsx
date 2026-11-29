import { useProfile } from "../settings/profile";
import { CatalogPicker } from "./CatalogPicker";

export function Exercises({ uid }: { uid: string }) {
  const { profile } = useProfile(uid);
  return (
    <div className="exercisesPage">
      <h1>Exercises</h1>
      <CatalogPicker uid={uid} profile={profile} />
    </div>
  );
}
