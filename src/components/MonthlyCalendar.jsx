import { useEffect, useState } from "preact/hooks";
import { AREAS, AREA_LABEL } from "../api.js";
import { monthCells, monthFromKey, monthKey } from "../dates.js";
import { fmtTotal } from "../format.js";
import { AreaIcon } from "./AreaIcon.jsx";
import { Portal } from "./ui/portal.jsx";

/* Rampas por área (mismo lenguaje que Graph.jsx). */
const RAMP_DEFECTO = ["#151515", "#241c4f", "#3d2f8f", "#7052d6", "#a78bfa"];
const RAMPS = {
  ingles: ["#151515", "#0f3d27", "#14633c", "#1f9d5c", "#3ddc84"],
  ejercicio: ["#151515", "#4a2a0c", "#8a4d14", "#cc7a1f", "#ffb366"],
  matematica: ["#151515", "#12304f", "#1b4f85", "#3a89dd", "#7db4ff"],
};
const LEVEL_FG = ["#c9c9c9", "#e6e0fa", "#efeafd", "#04140b", "#04140b"];

function lvlMin(min) {
  if (!(min > 0)) return 0;
  if (min <= 15) return 1;
  if (min <= 30) return 2;
  if (min <= 45) return 3;
  return 4;
}

/* Heatmap de un mes. Misma grícula y radios dinámicos que Graph.jsx. */
export function MonthGrid({
  month,
  rows,
  areaSel,
  today,
  selectedKey,
  onDayClick,
  active = true,
}) {
  const [tip, setTip] = useState(null);
  const mv = monthFromKey(month);
  const { y, m } = mv;
  const prefix = monthKey(y, m);

  useEffect(() => {
    setTip(null);
  }, [active, month, areaSel, rows]);

  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [tip]);

  function showTip(e, info) {
    const areas = (areaSel ? [areaSel] : AREAS)
      .map((area) => ({ area, secs: info?.byArea?.[area] || 0 }))
      .filter(({ secs }) => secs > 0);
    if (areas.length === 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const below = r.top < 140;
    setTip({
      areas,
      left: Math.min(Math.max(r.left + r.width / 2, 88), window.innerWidth - 88),
      top: below ? r.bottom + 8 : r.top - 8,
      below,
    });
  }

  const cells = monthCells(y, m);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  const cellAt = (r, c) => {
    if (r < 0 || r >= weeks.length || c < 0 || c >= 7) return null;
    const cell = weeks[r][c];
    return cell && !cell.outside ? cell : null;
  };
  const radiusOf = (r, c) => {
    if (!cellAt(r, c)) return "";
    const up = Boolean(cellAt(r - 1, c));
    const down = Boolean(cellAt(r + 1, c));
    const left = Boolean(cellAt(r, c - 1));
    const right = Boolean(cellAt(r, c + 1));
    const tl = !up && !left;
    const tr = !up && !right;
    const br = !down && !right;
    const bl = !down && !left;
    return [
      tl ? "rounded-tl-lg" : "",
      tr ? "rounded-tr-lg" : "",
      br ? "rounded-br-lg" : "",
      bl ? "rounded-bl-lg" : "",
    ].filter(Boolean).join(" ");
  };

  const dayInfo = new Map();
  for (const r of rows || []) {
    if (!r.key?.startsWith(prefix)) continue;
    if (!dayInfo.has(r.key)) {
      dayInfo.set(r.key, { total: 0, entries: [], byArea: { ingles: 0, ejercicio: 0, matematica: 0 } });
    }
    const info = dayInfo.get(r.key);
    info.total += r.secs;
    const a = r.area || "ingles";
    if (info.byArea[a] === undefined) info.byArea[a] = 0;
    info.byArea[a] += r.secs;
    info.entries.push(r);
  }

  const secsOf = (info) => (areaSel ? info?.byArea?.[areaSel] || 0 : info?.total || 0);
  const weekTotal = (row) => row.reduce((acc, c) => acc + (c ? secsOf(dayInfo.get(c.key)) : 0), 0);
  const loading = rows === null && active;
  const isCurrent = prefix === today.slice(0, 7);
  const ramp = RAMPS[areaSel] || RAMP_DEFECTO;

  return (
    <div class="flex flex-col gap-0">
      {weeks.map((row, wi) => (
        <div key={"w" + wi} class="grid grid-cols-[repeat(7,minmax(0,1fr))_76px] gap-0">
          {row.map((c, ci) => {
            const radius = radiusOf(wi, ci);
            const borders = [
              "border-border border-r border-b",
              cellAt(wi, ci - 1) ? "" : "border-l",
              cellAt(wi - 1, ci) ? "" : "border-t",
            ].join(" ");
            if (!c) return <div key={"x" + wi + "-" + ci} aria-hidden="true" />;
            if (c.outside) {
              return (
                <div
                  key={c.key}
                  aria-hidden="true"
                  class={`font-data relative flex aspect-square flex-col items-center justify-center p-[5px] text-center text-[13px] leading-none text-muted-foreground ${radius}`}
                >
                  <span class="opacity-[.45]">{c.day}</span>
                </div>
              );
            }
            if (loading) {
              return (
                <div
                  key={"s" + c.key}
                  aria-hidden="true"
                  class={`font-data aspect-square animate-pulse bg-muted ${borders} ${radius}`}
                />
              );
            }
            const info = dayInfo.get(c.key);
            const secs = secsOf(info);
            const lv = lvlMin(secs / 60);
            const isCurrentDay = isCurrent && c.key > today;
            const isToday = c.key === today;
            const isSel = active && selectedKey === c.key;
            const hasData = secs > 0;
            return (
              <button
                type="button"
                key={c.key}
                disabled={!hasData}
                tabIndex={active ? 0 : -1}
                onClick={() => onDayClick?.(c.key)}
                onMouseEnter={hasData ? (e) => showTip(e, info) : undefined}
                onMouseLeave={hasData ? () => setTip(null) : undefined}
                onFocus={hasData ? (e) => showTip(e, info) : undefined}
                onBlur={hasData ? () => setTip(null) : undefined}
                style={{ background: ramp[lv], color: LEVEL_FG[lv] }}
                class={`font-data relative flex aspect-square flex-col items-center justify-center p-[5px] text-center text-[13px] leading-none ${borders} ${radius} ${
                  isCurrentDay ? "pointer-events-none" : ""
                } ${hasData ? "cursor-pointer" : "pointer-events-none cursor-default"} ${
                  isSel ? "shadow-[inset_0_0_0_3px_var(--color-chart-2)]" : ""
                }`}
              >
                <span class={isToday ? "rounded-md bg-chart-2 px-1.5 py-0.5 font-semibold leading-none text-[#04140b]" : ""}>
                  {c.day}
                </span>
                <small class="hidden text-[13px] font-medium opacity-85">{hasData ? fmtTotal(secs) : ""}</small>
              </button>
            );
          })}
          <div class="font-data flex items-center justify-end pr-2 text-[13px] font-medium whitespace-nowrap text-muted-foreground tabular-nums">
            {rows !== null && weekTotal(row) > 0 ? fmtTotal(weekTotal(row)) : ""}
          </div>
        </div>
      ))}
      {tip && (
        <Portal>
          <div
            role="tooltip"
            class="pointer-events-none fixed z-[70] min-w-[120px] rounded-lg border border-border bg-card px-2.5 py-2 shadow-lg"
            style={{
              left: `${tip.left}px`,
              top: `${tip.top}px`,
              transform: tip.below
                ? "translate(-50%, 0)"
                : "translate(-50%, -100%)",
            }}
          >
            <span
              aria-hidden="true"
              class={`absolute left-1/2 size-2 -translate-x-1/2 rotate-45 border-border bg-card ${
                tip.below
                  ? "-top-1 border-l border-t"
                  : "-bottom-1 border-r border-b"
              }`}
            />
            <div class="relative flex flex-col gap-1">
              {tip.areas.map(({ area, secs }) => (
                <div
                  key={area}
                  class="flex items-center gap-1.5 whitespace-nowrap text-[12px] leading-4"
                >
                  <AreaIcon
                    area={area}
                    class="size-3.5"
                    style={{ color: `var(--area-${area})` }}
                  />
                  <span class="font-medium">{AREA_LABEL[area]}:</span>
                  <span class="font-data text-muted-foreground">
                    {fmtTotal(secs)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Portal>
      )}
    </div>
  );
}

export function MonthlyCalendar({
  month,
  rows,
  areaSel,
  today,
  selectedKey,
  onDayClick,
  active = true,
}) {
  return (
    <div class="space-y-4">
      <MonthGrid
        month={month}
        rows={rows}
        areaSel={areaSel}
        today={today}
        selectedKey={selectedKey}
        onDayClick={onDayClick}
        active={active}
      />
    </div>
  );
}
