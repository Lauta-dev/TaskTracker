import { useEffect } from "preact/hooks";
import { AREAS } from "../api.js";
import { monthCells, monthFromKey, monthKey } from "../dates.js";
import { fmtTotal } from "../format.js";
import { TooltipBubble, TooltipRow, useTooltip } from "./ui/tooltip.jsx";
import { MonthlySummary } from "./MonthlySummary.jsx";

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
  const { tip, showTip, hideTip } = useTooltip();
  const mv = monthFromKey(month);
  const { y, m } = mv;
  const prefix = monthKey(y, m);

  useEffect(() => {
    hideTip();
  }, [active, month, areaSel, rows]);

  function showDayTip(e, info) {
    const areas = (areaSel ? [areaSel] : AREAS)
      .map((area) => ({ area, secs: info?.byArea?.[area] || 0 }))
      .filter(({ secs }) => secs > 0);
    if (areas.length === 0) return;
    showTip(
      e,
      areas.map(({ area, secs }) => (
        <TooltipRow key={area} area={area} secs={secs} />
      )),
    );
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

  const cols = "repeat(7, var(--cell)) 76px";

  return (
    <div class="flex h-full w-full items-center justify-center overflow-hidden">
      <div
        class="flex flex-col"
        style={`--cell: min(calc((100cqw - 76px) / 7), calc((100cqh - 32px) / ${weeks.length}));`}
      >
        <div
          class="grid shrink-0 mb-2"
          style={`grid-template-columns: ${cols};`}
        >
          {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((w) => (
            <div
              key={w}
              class="font-data pb-1.5 text-center text-[12px] text-muted-foreground"
            >
              {w}
            </div>
          ))}
          <div class="font-data pb-1.5 pr-2 text-right text-xs text-muted-foreground">
            Sem
          </div>
        </div>
        {weeks.map((row, wi) => (
          <div
            key={"w" + wi}
            class="grid"
            style={`grid-template-columns: ${cols}; grid-auto-rows: var(--cell);`}
          >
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
                  class={`font-data relative flex flex-col items-center justify-center p-[5px] text-center text-[13px] leading-none text-muted-foreground ${radius}`}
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
                  class={`font-data animate-pulse bg-muted ${borders} ${radius}`}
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
                onMouseEnter={hasData ? (e) => showDayTip(e, info) : undefined}
                onMouseLeave={hasData ? hideTip : undefined}
                onFocus={hasData ? (e) => showDayTip(e, info) : undefined}
                onBlur={hasData ? hideTip : undefined}
                style={{ background: ramp[lv], color: LEVEL_FG[lv] }}
                class={`font-data relative flex flex-col items-center justify-center p-[5px] text-center text-[13px] leading-none ${borders} ${radius} ${
                  isCurrentDay ? "pointer-events-none" : ""
                } ${hasData ? "cursor-pointer" : "pointer-events-none cursor-default"} ${
                  isSel ? "shadow-[inset_0_0_0_3px_var(--color-chart-2)]" : ""
                }`}
              >
                <span class={`text-[17px] ${isToday ? "rounded-md bg-chart-2 px-1.5 py-0.5 font-semibold leading-none text-[#04140b]" : ""}`}>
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
      </div>
      <TooltipBubble tip={tip} />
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
    <div class="flex h-full min-h-0 flex-col gap-4">
      <div
        class="min-h-0 flex-1 overflow-hidden"
        style="container-type: size;"
      >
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
      <div class="shrink-0">
        <MonthlySummary month={month} rows={rows} areaSel={areaSel} />
      </div>
    </div>
  );
}
