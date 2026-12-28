import { Pencil, Trash2 } from "lucide-preact";
import { DropdownMenu, DropdownMenuItem } from "./ui/menu";
import { AreaIcon } from "./AreaIcon.jsx";
import { AREA_TILE } from "../pages/entry-form/presets.js";
import { fmtTotal } from "../format.js";
import { TooltipBubble, useTooltip } from "./ui/tooltip.jsx";

/* Un día del historial: fecha como encabezado y sus entradas debajo,
   con el mismo estilo de filas que el drawer de Graph.jsx. */
export function DailyRecord({ day, items, onEdit, onDelete }) {
  const total = items.reduce((acc, e) => acc + (e.secs || 0), 0);
  const { tip, showTip, hideTip } = useTooltip();

  return (
    <div class="rounded-xl border border-border bg-card p-3">
      <div class="flex items-center justify-between gap-2 mb-2">
        <span class="font-data text-[13px] font-semibold">{day}</span>
        <span class="font-data text-[12px] text-muted-foreground">{fmtTotal(total)}</span>
      </div>
      <ul class="divide-y divide-border">
        {items.length === 0 ? (
          <li class="py-2 text-center text-[12px] text-muted-foreground">Sin registros</li>
        ) : (
          items.map((e, idx) => {
            const a = e.area || "ingles";
            const sub = [e.habilidad, e.recurso && e.recurso !== "—" ? e.recurso : ""]
              .filter(Boolean)
              .join(" · ");
            return (
              <li
                key={idx}
                class="flex items-center gap-2.5 py-2"
                onMouseEnter={(ev) =>
                  showTip(
                    ev,
                    <span class="max-w-64 whitespace-normal break-words text-[12px] leading-4">
                      {e.titulo}
                    </span>,
                  )
                }
                onMouseLeave={hideTip}
              >
                <span
                  class="grid size-8 shrink-0 place-items-center rounded-sm"
                  style={{ background: AREA_TILE[a].bg, color: AREA_TILE[a].fg }}
                >
                  <AreaIcon area={a} class="size-4" />
                </span>
                <div class="min-w-0 flex-1">
                  <p class="flex items-center gap-1.5 text-[13px] font-medium leading-5">
                    {e.url ? (
                      <a
                        href={e.url}
                        target="_blank"
                        rel="noreferrer"
                        class="truncate text-chart-2 no-underline"
                      >
                        {e.titulo}
                      </a>
                    ) : (
                      <span class="truncate">{e.titulo}</span>
                    )}
                  </p>
                  {sub && <p class="truncate text-[11px] text-muted-foreground">{sub}</p>}
                </div>
                <span class="font-data shrink-0 text-[12px] font-semibold">
                  {e.secs > 0 ? fmtTotal(e.secs) : "—"}
                </span>
                {e.row ? (
                  <DropdownMenu label={`Opciones de ${e.titulo}`}>
                    <DropdownMenuItem onClick={() => onEdit?.(e)}>
                      <Pencil class="size-4" /> Editar
                    </DropdownMenuItem>
                    <DropdownMenuItem destructive onClick={() => onDelete?.(e)}>
                      <Trash2 class="size-4" /> Eliminar
                    </DropdownMenuItem>
                  </DropdownMenu>
                ) : null}
              </li>
            );
          })
        )}
      </ul>
      <TooltipBubble tip={tip} />
    </div>
  );
}
