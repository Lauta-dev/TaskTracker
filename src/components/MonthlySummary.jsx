import { currentMonth, dayKey, monthFromKey, monthKey } from "../dates.js";
import { fmtTotal } from "../format.js";

function Kpi({ value, label }) {
  return (
    <div class="rounded-xl bg-muted px-3 py-2">
      <b class="font-data block text-[15px] font-semibold leading-5">{value}</b>
      <span class="mt-0.5 block text-[11px] leading-tight text-muted-foreground">{label}</span>
    </div>
  );
}

/* Resumen del mes: total, rachas, días activos, promedio y filtros por área.
   Mismo diseño que el aside derecho de Graph.jsx. */
export function MonthlySummary({ month, rows, areaSel, onAreaToggle }) {
  const now = currentMonth();
  const mv = monthFromKey(month) || now;
  const { y, m } = mv;
  const prefix = monthKey(y, m);
  const today = dayKey(new Date());
  const isCurrent = prefix === monthKey(now.y, now.m);
  const daysInMonth = new Date(y, m, 0).getDate();
  const elapsed = isCurrent ? Number(today.slice(8, 10)) : prefix < monthKey(now.y, now.m) ? daysInMonth : 0;

  const dayInfo = new Map();
  for (const r of rows || []) {
    if (!r.key?.startsWith(prefix)) continue;
    if (!dayInfo.has(r.key)) {
      dayInfo.set(r.key, { total: 0, byArea: { ingles: 0, ejercicio: 0, matematica: 0 } });
    }
    const info = dayInfo.get(r.key);
    info.total += r.secs;
    const a = r.area || "ingles";
    if (info.byArea[a] === undefined) info.byArea[a] = 0;
    info.byArea[a] += r.secs;
  }

  const areaTotal = (a) => {
    let t = 0;
    for (const v of dayInfo.values()) t += v.byArea?.[a] || 0;
    return t;
  };
  const daySecs = (info) => (areaSel ? info?.byArea?.[areaSel] || 0 : info?.total || 0);

  const total = areaSel ? areaTotal(areaSel) : [...dayInfo.values()].reduce((acc, v) => acc + v.total, 0);
  const daysActive = [...dayInfo.values()].filter((v) => daySecs(v) > 0).length;
  const avg = daysActive > 0 ? total / daysActive : 0;

  let run = 0, best = 0;
  for (let d = 1; d <= elapsed; d++) {
    const key = `${prefix}-${String(d).padStart(2, "0")}`;
    if (daySecs(dayInfo.get(key)) > 0) {
      run++;
      if (run > best) best = run;
    } else {
      run = 0;
    }
  }

  return (
    <section class="flex flex-col gap-2.5 rounded-[20px] bg-card p-4">
      <p class="font-display text-[30px] font-semibold leading-[34px] tracking-tight">
        {rows === null ? (
          <span class="inline-block h-8 w-32 animate-pulse rounded bg-muted align-middle" />
        ) : (
          fmtTotal(total)
        )}
      </p>
      <div class="grid grid-cols-2 gap-1.5">
        <Kpi value={`${run} días`} label="Racha actual" />
        <Kpi value={`${best} días`} label="Mejor racha" />
        <Kpi value={`${daysActive} / ${elapsed}`} label="Días activos" />
        <Kpi value={daysActive ? fmtTotal(avg) : "—"} label="Promedio por día activo" />
      </div>
    </section>
  );
}
