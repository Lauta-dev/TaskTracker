import { parseDuration } from "../../parse.js";
import { fmtTotal } from "../../format.js";
import { field } from "./presets.js";

/* Duración con chips de un toque + ayuda en vivo.
   required: true la exige; false la deja opcional (ejercicio). */
export function DurationField({ value, onChange, required, chips = [] }) {
  const parsed = parseDuration(value);
  const labelText = required
    ? "Duración · 2m, 1h 30m, 24x5"
    : "Duración (opcional) · 2m, 1h 30m, 24x5";
  const showFormatted = value.trim() !== "" && !parsed.error;
  return (
    <div class="mb-4">
      <div class="relative">
        <input
          id="f-dur" type="text" value={value} onInput={(e) => onChange(e.target.value)}
          placeholder={labelText} aria-label={labelText}
          class={`${field} font-data ${showFormatted ? "pr-20" : ""}`}
        />
        {showFormatted && (
          <span
            class="pointer-events-none absolute inset-y-0 right-3 flex items-center font-data text-[13px] font-semibold text-chart-2"
            aria-live="polite"
          >
            {fmtTotal(parsed.secs)}
          </span>
        )}
      </div>
      {chips.length > 0 && (
        <div class="mt-2 flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onChange(c)}
              aria-pressed={value === c}
              class={`h-8 rounded-full px-3 font-data text-[12px] font-semibold transition-colors active:scale-95 ${value === c ? "bg-chart-2 text-background" : "bg-muted text-muted-foreground"}`}
            >
              {c}
            </button>
          ))}
        </div>
      )}
      {value.trim() === "" ? null : parsed.error ? (
        <p class="font-data mt-1.5 text-[12px] text-destructive" aria-live="polite">
          {parsed.error}
        </p>
      ) : null}
    </div>
  );
}
