import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import catalog from '../../../catalog/exercises.json';
import type { Exercise } from '../../domain/workout';
import { hasEquipmentFor, type TrainingProfile } from '../settings/profile';
import { ExerciseDialog, type OpenExercise } from './ExerciseDialog';

const equipment = [...new Set(catalog.exercises.flatMap((exercise) => exercise.mainEquipment))].sort();
const bodyParts = [...new Set(catalog.exercises.flatMap((exercise) => exercise.bodyParts))].sort();

export function CatalogPicker({ uid, profile, onAdd }: { uid: string; profile: TrainingProfile | undefined; onAdd?: (exercise: Exercise) => void }) {
  const [search, setSearch] = useState(''), [body, setBody] = useState(''), [gear, setGear] = useState('');
  // Opening the info dialog keeps the routine draft in place, so the name is not a navigation link.
  const [opened, setOpened] = useState<OpenExercise | null>(null);
  // Null means the person has not touched the toggle, so it follows whether the profile has equipment.
  const [onlyMineChoice, setOnlyMineChoice] = useState<boolean | null>(null);
  const owned = profile?.equipment;
  const onlyMine = onlyMineChoice ?? Boolean(owned?.length);
  const matches = useMemo(() => catalog.exercises.filter((exercise) => exercise.name.toLowerCase().includes(search.trim().toLowerCase()) && (!body || exercise.bodyParts.includes(body)) && (!gear || exercise.mainEquipment.includes(gear)) && (!onlyMine || hasEquipmentFor(exercise.mainEquipment, owned ?? []))), [search, body, gear, onlyMine, owned]);
  return <section className="catalog"><h2>Exercise library</h2><p className="hint">{catalog.exercises.length} exercises. Find your next movement.</p><label>Search exercises<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Try chest press or squat"/></label><div className="filters"><label>Body part<select value={body} onChange={(event) => setBody(event.target.value)}><option value="">All body parts</option>{bodyParts.map((part) => <option key={part}>{part}</option>)}</select></label><label>Equipment<select value={gear} onChange={(event) => setGear(event.target.value)}><option value="">All equipment</option>{equipment.map((item) => <option key={item}>{item}</option>)}</select></label></div><label className="checkRow onlyMine"><input type="checkbox" checked={onlyMine} onChange={(event) => setOnlyMineChoice(event.target.checked)}/>Only my equipment</label><p className="hint" role="status">{matches.length} exercises found</p>{onlyMine && !matches.length && <p className="hint">Nothing matches your equipment. Untick Only my equipment to see everything.</p>}<ul className="catalogList">{matches.map((exercise) => <li key={exercise.id}><div><strong><button type="button" className="exerciseNameButton" onClick={(event) => setOpened({ exercise, trigger: event.currentTarget })}>{exercise.name}</button></strong><small>{exercise.bodyParts.join(', ')} · {exercise.mainEquipment.join(', ') || 'Bodyweight'}</small></div>{onAdd && <button type="button" className="iconButton" aria-label={`Add ${exercise.name}`} disabled={!profile} onClick={() => onAdd(exercise)}><Plus size={20}/></button>}</li>)}</ul>{opened && <ExerciseDialog {...opened} uid={uid} onClose={() => setOpened(null)} />}</section>;
}
