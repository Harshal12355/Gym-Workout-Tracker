import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import catalog from '../../../catalog/exercises.json';
import type { Exercise } from '../../domain/workout';
const equipment = [...new Set(catalog.exercises.flatMap((exercise) => exercise.mainEquipment))].sort();
const bodyParts = [...new Set(catalog.exercises.flatMap((exercise) => exercise.bodyParts))].sort();
export function CatalogPicker({ onAdd }: { onAdd: (exercise: Exercise) => void }) {
  const [search, setSearch] = useState(''), [body, setBody] = useState(''), [gear, setGear] = useState('');
  const matches = useMemo(() => catalog.exercises.filter((exercise) => exercise.name.toLowerCase().includes(search.trim().toLowerCase()) && (!body || exercise.bodyParts.includes(body)) && (!gear || exercise.mainEquipment.includes(gear))), [search, body, gear]);
  return <section className="catalog"><h2>Exercise library</h2><p className="hint">510 exercises. Find your next movement.</p><label>Search exercises<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Try chest press or squat"/></label><div className="filters"><label>Body part<select value={body} onChange={(event) => setBody(event.target.value)}><option value="">All body parts</option>{bodyParts.map((part) => <option key={part}>{part}</option>)}</select></label><label>Equipment<select value={gear} onChange={(event) => setGear(event.target.value)}><option value="">All equipment</option>{equipment.map((item) => <option key={item}>{item}</option>)}</select></label></div><p className="hint" role="status">{matches.length} exercises found</p><ul className="catalogList">{matches.map((exercise) => <li key={exercise.id}><div><strong>{exercise.name}</strong><small>{exercise.bodyParts.join(', ')} · {exercise.mainEquipment.join(', ') || 'Bodyweight'}</small></div><button type="button" className="iconButton" aria-label={`Add ${exercise.name}`} onClick={() => onAdd(exercise)}><Plus size={20}/></button></li>)}</ul></section>;
}
