import { useState, useEffect } from "preact/hooks";
import { emitSending } from "../hooks/useSending.js";
import { DatePicker } from "../components/ui/date-picker.jsx";
import { AreaIcon } from "./AreaIcon.jsx";
import { COLS, AREAS, AREA_LABEL, postEntry, updateCells } from "../api.js";
import { useRows } from "../hooks/useRows.js";
import { parseDuration } from "../parse.js";
import { dayKey, monthFromKey, MONTH_LABEL } from "../dates.js";
import { fmtTotal, normalizeUrl, secsToHMS } from "../format.js";
import { PRESETS, field } from "../pages/entry-form/presets.js";
import { EnglishForm } from "../pages/entry-form/EnglishForm.jsx";
import { MathForm } from "../pages/entry-form/MathForm.jsx";
import { WorkoutForm } from "../pages/entry-form/WorkoutForm.jsx";
import { ContentField } from "../pages/entry-form/ContentField.jsx";
import { DurationField } from "../pages/entry-form/DurationField.jsx";
import knightBench from "../assets/hollow-knight-bench.webp";

const AREA_FORMS = {
  ingles: EnglishForm,
  matematica: MathForm,
  ejercicio: WorkoutForm,
};

/* Formulario de registro embebido (columna derecha de escritorio).
   Mismo shell que EntryForm: área, día, form específico, contenido+url,
   nota y submit. Al guardar llama a onAdd / onEdit en lugar de navegar. */
export function DailyEntryForm({ month, onAdd, onEdit, editing, defaultDay }) {
  const { rows } = useRows(month);

  const [area, setArea] = useState(
    editing?.area && AREAS.includes(editing.area) ? editing.area : "ingles",
  );
  const preset = PRESETS[area] || PRESETS.ingles;
  const areaRows = (rows || []).filter((r) => (r.area || "ingles") === area);
  const AreaForm = AREA_FORMS[area] || EnglishForm;

  const [dia, setDia] = useState(editing?.key || defaultDay || dayKey(new Date()));
  const [habilidad, setHabilidad] = useState(editing?.habilidad || "");
  const [recurso, setRecurso] = useState(editing?.recurso || "");
  const [duracion, setDuracion] = useState(editing ? fmtTotal(editing.secs || 0) : "");
  const [contenido, setContenido] = useState(editing?.titulo || "");
  const [url, setUrl] = useState(editing?.url || "");
  const [nota, setNota] = useState(editing?.notas || "");
  const [submitError, setSubmitError] = useState("");
  const [queuedMsg, setQueuedMsg] = useState("");
  const [sending, setSending] = useState(false);
  useEffect(() => {
    emitSending(sending);
  }, [sending]);
  useEffect(() => () => emitSending(false), []);

  /* Sincroniza los campos del formulario cuando cambia el registro a editar. */
  useEffect(() => {
    if (!editing) {
      // Nuevo registro: resetear valores por defecto.
      setArea("ingles");
      setDia(defaultDay || dayKey(new Date()));
      setHabilidad("");
      setRecurso("");
      setDuracion("");
      setContenido("");
      setUrl("");
      setNota("");
      setSubmitError("");
      setQueuedMsg("");
      setSending(false);
      return;
    }
    // Editar registro existente: poblar campos.
    const a = editing.area && AREAS.includes(editing.area) ? editing.area : "ingles";
    setArea(a);
    setDia(editing.key || dayKey(new Date()));
    setHabilidad(editing.habilidad || "");
    setRecurso(editing.recurso || "");
    setDuracion(editing.secs > 0 ? fmtTotal(editing.secs) : "");
    setContenido(editing.titulo || "");
    setUrl(editing.url || "");
    setNota(editing.notas || "");
    setSubmitError("");
    setQueuedMsg("");
    setSending(false);
  }, [editing]);

  /* Al elegir un día en el calendario, precargar esa fecha si no se edita. */
  useEffect(() => {
    if (!editing && defaultDay) setDia(defaultDay);
  }, [defaultDay, editing]);

  const parsed = parseDuration(duracion);
  const durOk = preset.durRequired
    ? !parsed.error && parsed.secs > 0
    : duracion.trim() === "" || (!parsed.error && parsed.secs > 0);
  const canSave =
    /^\d{4}-\d{2}-\d{2}$/.test(dia) &&
    durOk &&
    contenido.trim() !== "";

  function onSubmit(e) {
    e.preventDefault();
    if (sending) return;
    setSubmitError("");
    setQueuedMsg("");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return setSubmitError("Elegí un día válido.");
    if (!durOk) return setSubmitError(parsed.error || "Duración inválida.");
    if (!contenido.trim()) return setSubmitError("Poné qué hiciste en Contenido.");
    const finalUrl = normalizeUrl(url);
    const finalHora = parsed.secs > 0 ? secsToHMS(parsed.secs) : "";
    const finalHabilidad = habilidad || preset.habs[0];
    const finalRecurso = preset.hideRec
      ? "—"
      : recurso || preset.recs?.[0] || "—";
    setSending(true);

    const entrada = {
      fecha: dia,
      area,
      habilidad: finalHabilidad,
      recurso: finalRecurso,
      contenido: contenido.trim(),
      link: finalUrl,
      hora: finalHora,
      nota: nota.trim(),
    };

    if (editing?.row) {
      const changes = [];
      if (dia !== editing.key) changes.push({ col: COLS.fecha, newValue: dia });
      if (area !== (editing.area || "ingles")) changes.push({ col: COLS.area, newValue: area });
      if (finalHabilidad !== editing.habilidad) changes.push({ col: COLS.habilidad, newValue: finalHabilidad });
      if (!preset.hideRec && finalRecurso !== editing.recurso) changes.push({ col: COLS.recurso, newValue: finalRecurso });
      if (contenido.trim() !== editing.titulo || finalUrl !== editing.url) {
        changes.push({ col: COLS.contenido, newValue: { title: contenido.trim(), url: finalUrl } });
      }
      if (finalHora !== secsToHMS(editing.secs || 0) && !(finalHora === "" && !editing.secs)) {
        changes.push({ col: COLS.hora, newValue: finalHora });
      }
      if (nota.trim() !== (editing.notas || "")) changes.push({ col: COLS.nota, newValue: nota.trim() });
      updateCells(editing.row, changes).then(() => {
        window.dispatchEvent(new Event("tt:rows"));
        setSending(false);
        if (onEdit) onEdit({ ...entrada, row: editing.row, key: editing.key });
      }).catch(() => {
        setSending(false);
        setSubmitError("Sin conexión: no se pudo guardar el cambio.");
      });
      return;
    }
    postEntry(entrada).then((res) => {
      if (res === "queued") {
        setSending(false);
        setQueuedMsg("Sin conexión: quedó en cola, se manda solo.");
        return;
      }
      window.dispatchEvent(new Event("tt:rows"));
      setArea("ingles");
      setDia(defaultDay || dayKey(new Date()));
      setHabilidad("");
      setRecurso("");
      setDuracion("");
      setContenido("");
      setUrl("");
      setNota("");
      setSubmitError("");
      setQueuedMsg("");
      setSending(false);
      if (onAdd) onAdd(entrada);
    });
  }

  return (
    <div class="space-y-4">
      <form onSubmit={onSubmit}>
        <div class="mb-4" role="group" aria-label="Área">
          <div class="grid grid-cols-3 gap-1 rounded-md bg-muted p-1">
            {AREAS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => {
                  setArea(a);
                  setHabilidad("");
                  setRecurso("");
                }}
                aria-pressed={area === a}
                class={`flex h-9 items-center justify-center gap-1.5 rounded-sm text-[13px] font-semibold transition-colors ${area === a ? "bg-card text-foreground" : "text-muted-foreground"}`}
              >
                <AreaIcon area={a} class="size-4" />
                {AREA_LABEL[a]}
              </button>
            ))}
          </div>
        </div>
        <div class="mb-4">
          <DatePicker
            value={dia ? new Date(dia + "T12:00:00") : undefined}
            onValueChange={(d) => { if (d) setDia(dayKey(d)); }}
            placeholder="Día"
            aria-label="Día"
          />
        </div>

        <AreaForm
          preset={preset}
          habilidad={habilidad}
          setHabilidad={setHabilidad}
          recurso={recurso}
          setRecurso={setRecurso}
          duracion={duracion}
          setDuracion={setDuracion}
          rows={areaRows}
          url={url}
          contenido={contenido}
          setContenido={setContenido}
        />

        <ContentField
          value={contenido}
          onChange={setContenido}
          url={url}
          onUrlChange={setUrl}
        />

        <div class="mb-5">
          <textarea
            id="f-nota" rows={3} value={nota} onInput={(e) => setNota(e.target.value)}
            placeholder="Nota" aria-label="Nota" class={field}
          />
        </div>

        {submitError && <p class="mb-3 text-sm text-destructive">{submitError}</p>}
        {queuedMsg && <p class="mb-3 text-sm text-chart-2">{queuedMsg}</p>}

        <button
          type="submit"
          disabled={!canSave || sending}
          class="h-11 w-full rounded-md bg-chart-2 text-sm font-semibold text-background transition-opacity active:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {sending ? "Guardando…" : editing ? "Guardar cambios" : "Guardar"}
        </button>
      </form>
      <img
        src={knightBench}
        alt="El Caballero de Hollow Knight descansando en una banca"
        class="mx-auto mt-2 h-auto w-full max-w-[260px] select-none"
        decoding="async"
      />
    </div>
  );
}
