import {
  Select, SelectContent, SelectItem, SelectLabel, SelectTrigger, SelectValue,
} from "../../components/ui/menu";
import { DurationField } from "./DurationField.jsx";
import { listOptions } from "../../activities.js";

/* Ejercicio: Disciplina por parte del cuerpo (sin Lugar),
   duración opcional con chips. */
export function WorkoutForm({ preset, habilidad, setHabilidad, duracion, setDuracion, rows }) {
  const habs = listOptions("ejercicio", "hab", rows);
  return (
    <>
      <div class="mb-4">
        <Select value={habilidad} onValueChange={setHabilidad}>
          <SelectTrigger id="f-hab" aria-label={preset.habLabel}>
            <SelectValue placeholder={preset.habLabel} />
          </SelectTrigger>
          <SelectContent>
            <SelectLabel>{preset.habLabel}</SelectLabel>
            {habs.map((h) => <SelectItem key={h} value={h}>{h}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <DurationField value={duracion} onChange={setDuracion} required={preset.durRequired} chips={preset.chips} />
    </>
  );
}
