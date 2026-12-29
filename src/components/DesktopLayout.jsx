import { useState, useEffect, useRef, useCallback } from "preact/hooks";
import { useLocation } from "wouter";
import { Calendar, ChevronLeft, ChevronRight, PanelLeftClose, PanelLeftOpen } from "lucide-preact";
import { useRows, cachedRows, prefetchRows } from "../hooks/useRows.js";
import { AREAS, AREA_LABEL, deleteRowApi, getMonthlyTotals } from "../api.js";
import { dayKey, monthFromKey, monthKey, MONTH_LABEL } from "../dates.js";
import { DailyRecord } from "./DailyRecord.jsx";
import { SendingIndicator } from "./SendingIndicator.jsx";
import { useSending } from "../hooks/useSending.js";
import { MonthlyCalendar } from "./MonthlyCalendar.jsx";
import { DailyEntryForm } from "./DailyEntryForm.jsx";
import { Pie } from "../components/Pie.jsx";
import { DropdownMenu, DropdownMenuItem } from "./ui/menu.jsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "./ui/alert-dialog.jsx";

const MESES_CORTO = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

const AREA_FILTER_CLASS = Object.freeze({
  ingles: { selected: "bg-green-900", hover: "hover:bg-green-900" },
  ejercicio: { selected: "bg-amber-900", hover: "hover:bg-amber-900" },
  matematica: { selected: "bg-blue-900", hover: "hover:bg-blue-900" },
});

/** Layout de escritorio: calendario + formulario, con sidebar desplegable. */
export function DesktopLayout({ month }) {
  const [displayMonth, setDisplayMonth] = useState(month);
  const { rows: apiRows } = useRows(displayMonth);
  const { y, m } = monthFromKey(displayMonth);
  const [, navigate] = useLocation();
  const today = dayKey(new Date());

  const [areaSel, setAreaSel] = useState(null);
  const [daySelKey, setDaySelKey] = useState(null);
  const [editing, setEditing] = useState(null);
  const [view, setView] = useState("grilla");
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [rowError, setRowError] = useState("");
  const [animating, setAnimating] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sending = useSending();

  /* Sincroniza el mes visible con la URL (?month=). */
  useEffect(() => {
    if (month) setDisplayMonth(month);
  }, [month]);

  /* Al cambiar de mes se descartan edición y selección de día. */
  useEffect(() => {
    setDaySelKey(null);
    setEditing(null);
    setRowError("");
  }, [displayMonth]);

  /* Vista pastel: totales mensuales. */
  const [pieArea, setPieArea] = useState(null);
  const [monthly, setMonthly] = useState(null);

  useEffect(() => {
    if (view !== "pastel") {
      setMonthly(null);
      return;
    }
    let alive = true;
    setMonthly(null);
    getMonthlyTotals(pieArea)
      .then((mm) => {
        if (alive) setMonthly(mm);
      })
      .catch(() => {
        if (alive) setMonthly([]);
      });
    return () => {
      alive = false;
    };
  }, [view, pieArea]);

  /* ---- Carrusel de meses (estilo Graph.jsx) ---- */
  const clipRef = useRef(null);
  const trackRef = useRef(null);
  const animRef = useRef(false);
  const shiftTimerRef = useRef(null);
  const [, setNeighborTick] = useState(0);

  useEffect(
    () => () => {
      window.clearTimeout(shiftTimerRef.current);
    },
    [],
  );

  /* Mes actual y vecinos para el carrusel. */
  const prevDate = new Date(y, m - 2, 1);
  const nextDate = new Date(y, m, 1);
  const prevKey = monthKey(prevDate.getFullYear(), prevDate.getMonth() + 1);
  const nextKey = monthKey(nextDate.getFullYear(), nextDate.getMonth() + 1);

  const panelKeys = [prevKey, displayMonth, nextKey];
  const panelRows = (key) =>
    key === displayMonth ? cachedRows(key) ?? apiRows : cachedRows(key);

  const setDx = useCallback((px, animate) => {
    const t = trackRef.current;
    if (!t) return;
    t.style.transition = animate
      ? "transform 260ms cubic-bezier(.22,.61,.36,1)"
      : "none";
    t.style.setProperty("--swipe-dx", `${px}px`);
  }, []);

  const shiftMonth = useCallback(
    (dir) => {
      if (animRef.current) return;
      const { y: yy, m: mm } = monthFromKey(displayMonth);
      const nm = dir === 1 ? (mm === 12 ? 1 : mm + 1) : mm === 1 ? 12 : mm - 1;
      const ny = dir === 1 ? (mm === 12 ? yy + 1 : yy) : mm === 1 ? yy - 1 : yy;
      const nextMonthKey = monthKey(ny, nm);

      animRef.current = true;
      setAnimating(true);
      const w = clipRef.current?.clientWidth || 0;

      setDx(-dir * (w + 24), true);

      shiftTimerRef.current = window.setTimeout(() => {
        setDisplayMonth(nextMonthKey);
        setDx(0, false);
        animRef.current = false;
        setAnimating(false);
        navigate(`/?month=${nextMonthKey}`);
      }, 260);
    },
    [displayMonth, setDx, navigate],
  );

  const mesAnterior = () => shiftMonth(-1);
  const mesSiguiente = () => shiftMonth(1);

  /* Precarga meses vecinos. */
  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(() => {
      Promise.all([prefetchRows(prevKey), prefetchRows(nextKey)]).then(() => {
        if (alive) setNeighborTick((v) => v + 1);
      });
    }, 300);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [prevKey, nextKey]);

  const mesRows = (apiRows || []).filter((r) =>
    r.key?.startsWith(displayMonth + "-"),
  );
  const rowsFiltrados = areaSel
    ? mesRows.filter((r) => (r.area || "ingles") === areaSel)
    : mesRows;
  const filasMes = [...rowsFiltrados].sort((a, b) =>
    b.key.localeCompare(a.key),
  );

  const rowsByDay = {};
  rowsFiltrados.forEach((r) => {
    const k = r.key;
    if (!k) return;
    if (!rowsByDay[k]) rowsByDay[k] = [];
    rowsByDay[k].push(r);
  });

  const formatDay = (key) => {
    const matched = String(key || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!matched) return key;
    const d = Number(matched[3]);
    const mes = Number(matched[2]) - 1;
    return `${d} de ${MESES_CORTO[mes]}`;
  };

  const sortedDays = Object.keys(rowsByDay).sort((a, b) => b.localeCompare(a));

  function askDelete(r) {
    setRowError("");
    setPendingDelete(r);
  }

  async function confirmDelete() {
    const r = pendingDelete;
    if (!r || r.row == null) return;
    setDeleting(true);
    setRowError("");
    try {
      await deleteRowApi(r.row);
      if (editing?.row === r.row) setEditing(null);
      setPendingDelete(null);
      window.dispatchEvent(new Event("tt:rows"));
    } catch {
      setPendingDelete(null);
      setRowError("Sin conexión: no se pudo eliminar.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div class="flex w-full h-[calc(100vh-2rem)] min-h-0 overflow-hidden bg-background text-foreground">
      {/* ===== SIDEBAR: HISTORIAL ===== */}
      <div
        class={`shrink-0 overflow-hidden transition-[width,margin-right] duration-200 ease-out ${
          sidebarOpen ? "w-80 mr-4" : "w-0 mr-0"
        }`}
      >
        <aside class="flex h-full w-80 min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-background">
          <div class="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col space-y-2">
            <div class="grid grid-cols-3 gap-1 mb-3 border-b border-border pb-2">
              {AREAS.map((a) => {
                const isSel = areaSel === a;
                const palette = AREA_FILTER_CLASS[a] || AREA_FILTER_CLASS.ingles;
                return (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={isSel}
                    onClick={() => setAreaSel((cur) => (cur === a ? null : a))}
                    class={`flex items-center justify-center gap-1 rounded-sm px-2 py-1 text-[11px] font-medium transition-colors duration-200 ${isSel ? `${palette.selected} text-white` : `bg-muted text-foreground ${palette.hover} hover:text-white`}`}
                  >
                    <i
                      class="size-2.5 shrink-0 rounded-sm"
                      style={{ background: `var(--area-${a})` }}
                    />
                    <span class="min-w-0 truncate text-center">
                      {AREA_LABEL[a]}
                    </span>
                  </button>
                );
              })}
            </div>
            {rowError && (
              <p class="text-[11px] text-destructive" role="alert">
                {rowError}
              </p>
            )}
            {apiRows === null ? (
              <div class="space-y-2" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <div
                    key={"h" + i}
                    class="h-24 animate-pulse rounded-xl bg-muted"
                  />
                ))}
              </div>
            ) : sortedDays.length === 0 ? (
              <div class="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-[12px] text-muted-foreground">
                <div class="flex size-14 items-center justify-center rounded-full bg-chart-2">
                  <Calendar class="size-7 text-background" />
                </div>
                <p>Sin registros en este mes</p>
              </div>
            ) : (
              sortedDays.map((key) => (
                <DailyRecord
                  key={key}
                  day={formatDay(key)}
                  items={rowsByDay[key]}
                  onEdit={(e) => {
                    setRowError("");
                    setEditing(e);
                  }}
                  onDelete={askDelete}
                />
              ))
            )}
          </div>
        </aside>
      </div>

      <div class="grid flex-1 w-full min-w-0 min-h-0 gap-4 grid-cols-3">
      {/* ===== A: CALENDARIO ===== */}
      <section class="col-span-2 min-w-0 min-h-0 flex flex-col overflow-hidden rounded-2xl border border-border bg-background">
        <header class="shrink-0 p-4 border-b border-border bg-background/50 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-expanded={sidebarOpen}
              aria-label={
                sidebarOpen
                  ? "Ocultar historial"
                  : "Mostrar historial"
              }
              title={
                sidebarOpen
                  ? "Ocultar historial"
                  : "Mostrar historial"
              }
              class="flex size-8 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {sidebarOpen ? (
                <PanelLeftClose class="size-4" />
              ) : (
                <PanelLeftOpen class="size-4" />
              )}
            </button>
            <h1 class="font-display text-xl font-semibold tracking-tight capitalize">
              {MONTH_LABEL(displayMonth)}
            </h1>
          </div>
          <div class="flex items-center gap-2">
            <SendingIndicator sending={sending} />
            <button
              type="button"
              onClick={mesAnterior}
              disabled={animating}
              class="flex size-9 items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-muted active:bg-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              aria-label="Mes anterior"
            >
              <ChevronLeft class="size-4" />
            </button>
            <button
              type="button"
              onClick={mesSiguiente}
              disabled={animating}
              class="flex size-9 items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-muted active:bg-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              aria-label="Mes siguiente"
            >
              <ChevronRight class="size-4" />
            </button>
            <DropdownMenu label="Cambiar vista" triggerLabel="Vista">
              <DropdownMenuItem onClick={() => setView("grilla")}>
                Grilla
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setView("pastel")}>
                Pastel
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setView("tabla")}>
                Tabla
              </DropdownMenuItem>
            </DropdownMenu>
          </div>
        </header>

        <div class="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {view === "grilla" && (
            <div class="flex h-full min-h-0 flex-col">
              {/* Carrusel: solo el MonthlyCalendar se desliza. */}
              <div ref={clipRef} class="min-h-0 flex-1 overflow-hidden">
                <div
                  ref={trackRef}
                  class="flex gap-6 will-change-transform h-full"
                  style={{
                    transform: `translateX(calc(-100% - 24px + var(--swipe-dx, 0px)))`,
                  }}
                >
                  {panelKeys.map((key) => {
                    const isActive = key === displayMonth;
                    return (
                      <div
                        key={key}
                        aria-hidden={!isActive}
                        class={`shrink-0 w-full h-full flex flex-col ${
                          isActive ? "" : "pointer-events-none"
                        }`}
                      >
                        <MonthlyCalendar
                          month={key}
                          rows={panelRows(key)}
                          areaSel={areaSel}
                          today={today}
                          active={isActive}
                          selectedKey={isActive ? daySelKey : null}
                          onDayClick={
                            isActive
                              ? (key2) => {
                                  setDaySelKey(key2);
                                  setEditing(null);
                                }
                              : null
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {view === "pastel" && (
            <div key="pastel">
              {monthly === null ? (
                <div class="rounded-2xl bg-card px-4 py-4">
                  <div class="mx-auto size-[220px] animate-pulse rounded-full bg-muted" />
                  <div class="mt-3 space-y-1">
                    {[0, 1, 2].map((i) => (
                      <div
                        key={"p" + i}
                        class="h-9 animate-pulse rounded-sm bg-muted"
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <Pie
                  key={pieArea || "all"}
                  data={monthly}
                  area={pieArea}
                  onAreaChange={setPieArea}
                />
              )}
            </div>
          )}

          {view === "tabla" && (
            <div key="tabla" class="overflow-hidden rounded-2xl bg-card">
              {apiRows === null ? (
                <div class="space-y-2 p-3" aria-hidden="true">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={"t" + i}
                      class="h-12 animate-pulse rounded-md bg-muted"
                    />
                  ))}
                </div>
              ) : filasMes.length > 0 ? (
                <table class="w-full table-fixed text-left text-[13px]">
                  <thead>
                    <tr class="font-data text-[10px] uppercase tracking-widest text-muted-foreground">
                      <th class="w-10 px-3 py-2 font-medium">Día</th>
                      <th class="px-3 py-2 font-medium">Actividad</th>
                      <th class="w-20 px-3 py-2 text-right font-medium">
                        Tiempo
                      </th>
                      <th class="w-15 px-2 py-2"></th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    {filasMes.map((r, i) => (
                      <tr key={r.key + "-" + i}>
                        <td class="whitespace-nowrap px-3 py-2 font-data text-muted-foreground">
                          {r.key.slice(8, 10)}
                        </td>
                        <td class="px-3 py-2">
                          <p class="font-medium leading-snug">
                            {r.url ? (
                              <a
                                href={r.url}
                                target="_blank"
                                rel="noreferrer"
                                class="text-chart-2 underline underline-offset-2"
                                title={r.titulo}
                              >
                                {r.titulo}
                              </a>
                            ) : (
                              <span class="truncate" title={r.titulo}>
                                {r.titulo}
                              </span>
                            )}
                          </p>
                          <p class="truncate text-[11px] text-muted-foreground">
                            {r.recurso && r.recurso !== "—"
                              ? `${r.habilidad} · ${r.recurso}`
                              : r.habilidad}
                          </p>
                        </td>
                        <td class="whitespace-nowrap px-3 py-2 text-right font-data font-semibold">
                          {r.secs > 0
                            ? (() => {
                                const h = Math.floor(r.secs / 3600);
                                const min = Math.floor((r.secs % 3600) / 60);
                                const s = r.secs % 60;
                                return h > 0
                                  ? `${h}:${String(min).padStart(2, "0")}:${String(s).padStart(2, "0")}`
                                  : `${min}:${String(s).padStart(2, "0")}`;
                              })()
                            : "—"}
                        </td>
                        <td class="whitespace-nowrap py-2 pl-4 pr-2 text-right">
                          {r.row ? (
                            <DropdownMenu label={`Opciones de ${r.titulo}`}>
                              <DropdownMenuItem
                                onClick={() => {
                                  setRowError("");
                                  setEditing(r);
                                }}
                              >
                                <span class="size-5">✎</span> Editar
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                destructive
                                onClick={() => askDelete(r)}
                              >
                                <span class="size-5">🗑</span> Eliminar
                              </DropdownMenuItem>
                            </DropdownMenu>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p class="px-4 py-3 text-sm text-muted-foreground">
                  {areaSel
                    ? "Sin registros de esta área este mes."
                    : "Sin registros este mes."}
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ===== C: FORMULARIO ===== */}
      <aside class="col-start-3 min-w-0 min-h-0 flex flex-col overflow-hidden rounded-2xl border border-border bg-background">
        <div class="flex-1 min-h-0 overflow-y-auto p-4">
          <DailyEntryForm
            month={displayMonth}
            editing={editing}
            defaultDay={daySelKey}
            onAdd={() => setEditing(null)}
            onEdit={() => setEditing(null)}
          />
        </div>
        {editing && (
          <div class="p-4 border-t border-border bg-background/50 flex-shrink-0">
            <button
              type="button"
              onClick={() => setEditing(null)}
              class="w-full text-left text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Cancelar edición
            </button>
          </div>
        )}
      </aside>

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(v) => {
          if (!v && !deleting) setPendingDelete(null);
        }}
        label="Eliminar registro"
      >
        <AlertDialogTitle>Eliminar registro</AlertDialogTitle>
        <AlertDialogDescription>
          {pendingDelete
            ? `¿Eliminar "${pendingDelete.titulo}"? Esta acción no se puede deshacer.`
            : ""}
        </AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => setPendingDelete(null)}>
            Cancelar
          </AlertDialogCancel>
          <AlertDialogAction
            destructive
            disabled={deleting}
            onClick={confirmDelete}
          >
            {deleting ? "Eliminando…" : "Eliminar"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialog>
      </div>
    </div>
  );
}
