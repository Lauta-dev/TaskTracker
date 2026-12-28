import { useState } from "preact/hooks";
import { Calendar, Clock, FileText, Plus } from "lucide-preact";
import { useRows } from "../hooks/useRows.js";
import { monthCells, monthFromKey, MONTH_LABEL } from "../dates.js";
import { fmtTotal, fmtShort } from "../format.js";

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

/** Fila de historial para el sidebar izquierdo. */
function RegistroDia({ key, items }) {
  const total = items.reduce((s, r) => s + (r.seconds || 0), 0);
  return (
    <div key={key} class="flex flex-col gap-1">
      <div class="flex items-center gap-2">
        <span class="text-[11px] uppercase tracking-widest text-muted-foreground">
          {key.slice(5).replace("-", "/")}
        </span>
        <span class="ml-auto text-[11px] font-mono text-muted-foreground">
          {fmtShort(total)}
        </span>
      </div>
      {items.map((r) => (
        <div key={r.id || r.row} class="flex items-center gap-2 px-2 py-1 rounded-md text-[12px] hover:bg-muted cursor-pointer transition-colors">
          <FileText class="size-3.5 text-muted-foreground shrink-0" />
          <span class="min-w-0 truncate text-foreground">{r.content ?? r.descripcion ?? "Registro"}</span>
          <span class="ml-auto text-[11px] font-mono text-chart-2">{fmtShort(r.seconds || 0)}</span>
        </div>
      ))}
    </div>
  );
}

/** Tarjeta métrica del resumen mensual. */
function Metrica({ label, valor, sub, icono }) {
  return (
    <div class="rounded-md border border-border bg-card p-3 flex flex-col">
      {icono && (
        <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-chart-2 mb-2">
          <icono class="size-4" />
        </div>
      )}
      <div class="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div class="text-[20px] font-semibold text-foreground">{valor}</div>
      {sub && <div class="text-[11px] text-muted-foreground">{sub}</div>}
    </div>
  );
}

/** Layout de escritorio: 3 columnas (historial | centro | formulario). */
export function DesktopLayout({ month, onAdd, onEdit }) {
  const { rows, error } = useRows(month);
  const { y, m } = monthFromKey(month);
  const cells = monthCells(y, m);

  const rowsByDay = {};
  (rows || []).forEach((r) => {
    const k = r.day || (r.created_at ? String(r.created_at).slice(0, 10) : null);
    if (!k) return;
    if (!rowsByDay[k]) rowsByDay[k] = [];
    rowsByDay[k].push(r);
  });

  const diasConRegistros = Object.keys(rowsByDay).length;
  const totalSecs = (rows || []).reduce((s, r) => s + (r.seconds || 0), 0);
  const mediaSecs = diasConRegistros ? totalSecs / diasConRegistros : 0;

  const [form, setForm] = useState({
    fecha: new Date().toISOString().slice(0, 10),
    descripcion: "",
    horas: "",
  });

  function onSubmit(e) {
    e.preventDefault();
    if (!form.descripcion.trim()) return;
    const segundos = Math.max(0, Math.round(Number(form.horas || 0) * 3600));
    const entrada = {
      day: form.fecha,
      content: form.descripcion,
      seconds: segundos,
    };
    if (onAdd) onAdd(entrada);
    setForm({ fecha: new Date().toISOString().slice(0, 10), descripcion: "", horas: "" });
  }

  return (
    <div class="flex h-dvh min-h-0 bg-background text-foreground">
      {/* ===== IZQUIERDA: SIDEBAR DE REGISTROS (HISTORIAL) ===== */}
      <aside class="w-80 shrink-0 border-r border-border bg-background flex flex-col">
        <div class="p-4 flex-shrink-0">
          <div class="flex items-center gap-2 mb-3">
            <Calendar class="size-4 text-muted-foreground" />
            <h2 class="font-semibold text-[15px] tracking-tight">Historial</h2>
          </div>
          <p class="text-[11px] uppercase tracking-widest text-muted-foreground mb-3">
            Registros del mes
          </p>
          <div class="flex-1 overflow-y-auto space-y-2">
            {Object.entries(rowsByDay).length === 0 ? (
              <div class="h-full flex flex-col items-center justify-center text-[12px] text-muted-foreground">
                Sin registros en este mes
              </div>
            ) : (
              Object.entries(rowsByDay)
                .sort(([a], [b]) => b.localeCompare(a))
                .map(([key, items]) => <RegistroDia key={key} key={key} items={items} />)
            )}
          </div>
        </div>
        {error && (
          <div class="p-4 flex-shrink-0 text-[11px] text-destructive bg-destructive/10 rounded-b-md border-b border-border">
            {error}
          </div>
        )}
      </aside>

      {/* ===== CENTRO: HEADER + CALENDARIO + RESUMEN ===== */}
      <section class="flex-1 flex flex-col min-h-0">
        <header class="shrink-0 p-4 border-b border-border bg-background/50 backdrop-blur">
          <h1 class="text-2xl font-display font-semibold tracking-tight">
            {MONTH_LABEL(month)}
          </h1>
        </header>

        <div class="flex-1 overflow-y-auto p-4">
          {/* Calendario */}
          <div class="mb-6">
            <div class="grid grid-cols-7 text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
              {DIAS.map((d) => (
                <div key={d} class="text-center">{d}</div>
              ))}
            </div>
            <div class="grid grid-cols-7 gap-1">
              {cells.map((cell) => {
                const diaRows = rowsByDay[cell.key] || [];
                const tiene = diaRows.length > 0;
                return (
                  <div
                    key={cell.key}
                    class={`aspect-square rounded-md flex items-center justify-center text-[12px] relative transition-colors ${
                      cell.outside
                        ? "text-muted-foreground/40 border-transparent"
                        : tiene
                          ? "bg-chart-2/10 border border-chart-2 text-chart-2"
                          : "border border-border text-foreground/60 hover:bg-muted"
                    }`}
                  >
                    <span class="z-10">{cell.day}</span>
                    {tiene && (
                      <span class="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-chart-2" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Resumen del mes (footer del centro) */}
          <div class="mt-auto pt-6 border-t border-border">
            <div class="text-[11px] uppercase tracking-widest text-muted-foreground mb-3">
              Resumen del mes
            </div>
            <div class="grid grid-cols-3 gap-3">
              <Metrica
                label="Total"
                valor={fmtTotal(totalSecs)}
                sub={diasConRegistros + " días con registros"}
                icono={Clock}
              />
              <Metrica
                label="Días"
                valor={diasConRegistros}
                sub={"de " + cells.filter((c) => !c.outside).length + " del mes"}
                icono={Calendar}
              />
              <Metrica
                label="Media"
                valor={fmtShort(mediaSecs)}
                sub="por día activo"
                icono={FileText}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ===== DERECHA: SIDEBAR DE FORMULARIO ===== */}
      <aside class="w-80 shrink-0 border-l border-border bg-background flex flex-col">
        <div class="p-4 flex-shrink-0">
          <h2 class="font-semibold text-[15px] tracking-tight mb-3">Formulario</h2>

          <form onSubmit={onSubmit} class="space-y-3">
            <div>
              <label class="block text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
                Fecha
              </label>
              <input
                type="date"
                value={form.fecha}
                onInput={(e) => setForm({ ...form, fecha: e.target.value })}
                class="w-full rounded-md border border-input bg-background px-2 py-1.5 text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div>
              <label class="block text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
                Descripción
              </label>
              <textarea
                value={form.descripcion}
                onInput={(e) => setForm({ ...form, descripcion: e.target.value })}
                rows={3}
                class="w-full rounded-md border border-input bg-background px-2 py-1.5 text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder="¿Qué hiciste?"
              />
            </div>

            <div>
              <label class="block text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
                Horas
              </label>
              <input
                type="number"
                step="0.25"
                value={form.horas}
                onInput={(e) => setForm({ ...form, horas: e.target.value })}
                class="w-full rounded-md border border-input bg-background px-2 py-1.5 text-[13px] focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder="0.0"
              />
            </div>

            <button
              type="submit"
              class="w-full flex items-center justify-center gap-2 rounded-xl bg-chart-2 px-3 py-2 text-[13px] font-medium text-background active:opacity-90 disabled:opacity-50"
              disabled={!form.descripcion.trim()}
            >
              <Plus class="size-4" /> AGREGAR REGISTRO
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
