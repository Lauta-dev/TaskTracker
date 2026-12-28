import {
  Select, SelectContent, SelectItem, SelectLabel, SelectTrigger, SelectValue,
} from "../../components/ui/menu";
import { DurationField } from "./DurationField.jsx";
import { field } from "./presets.js";
import { listOptions } from "../../activities.js";

/* Matemática: Tema libre con sugerencias (los temas son infinitos),
   Fuente en select, duración con chips. */
export function MathForm({ preset, habilidad, setHabilidad, recurso, setRecurso, duracion, setDuracion, rows }) {
  const temas = listOptions("matematica", "hab", rows);
  const recs = listOptions("matematica", "rec", rows);
  return (
    <>
      <div class="mb-4">
        <input
          id="f-hab" type="text" value={habilidad} list="f-temas"
          onInput={(e) => setHabilidad(e.target.value)}
          placeholder={preset.habLabel}
          aria-label={preset.habLabel}
          class={field}
        />
        <datalist id="f-temas">
          {temas.map((t) => <option key={t} value={t} />)}
        </datalist>
      </div>

      <div class="mb-4">
        <Select value={recurso} onValueChange={setRecurso}>
          <SelectTrigger id="f-rec" aria-label={preset.recLabel}>
            <SelectValue placeholder={preset.recLabel} />
          </SelectTrigger>
          <SelectContent>
            <SelectLabel>{preset.recLabel}</SelectLabel>
            {recs.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <DurationField value={duracion} onChange={setDuracion} required={preset.durRequired} chips={preset.chips} />
    </>
  );
}
