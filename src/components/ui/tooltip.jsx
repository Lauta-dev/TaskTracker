import { useEffect, useState } from "preact/hooks";
import { AREA_LABEL } from "../../api.js";
import { fmtTotal } from "../../format.js";
import { AreaIcon } from "../AreaIcon.jsx";
import { Portal } from "./portal.jsx";

/* Tooltip flotante reutilizable. `useTooltip()` expone el estado y los
   handlers para mostrar/ocultar; `TooltipBubble` lo pinta en un Portal
   para que no lo recorte el overflow del contenedor. */
export function useTooltip() {
  const [tip, setTip] = useState(null);
  const open = tip !== null;

  useEffect(() => {
    if (!open) return;
    const hide = () => setTip(null);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [open]);

  /* Tooltip regular: anclado al elemento disparador, centrado arriba
     (o abajo si no hay espacio), estilo shadcn. */
  function showTip(e, content) {
    if (!content) return;
    const r = e.currentTarget.getBoundingClientRect();
    const below = r.top < 110;
    setTip({
      content,
      left: Math.min(
        Math.max(r.left + r.width / 2, 132),
        window.innerWidth - 132,
      ),
      top: below ? r.bottom + 10 : r.top - 10,
      below,
    });
  }

  function hideTip() {
    setTip(null);
  }

  return { tip, showTip, hideTip };
}

export function TooltipBubble({ tip }) {
  if (!tip) return null;
  return (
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
            tip.below ? "-top-1 border-l border-t" : "-bottom-1 border-r border-b"
          }`}
        />
        <div class="relative flex flex-col gap-1">{tip.content}</div>
      </div>
    </Portal>
  );
}

/* Fila estándar del tooltip: [icono del área] Label: valor.
   Por defecto el valor es la duración; con children se muestra texto libre. */
export function TooltipRow({ area, secs, children, wrap = false }) {
  const hasText = children != null;
  return (
    <div
      class={`flex gap-1.5 text-[12px] leading-4 ${
        wrap
          ? "max-w-64 items-start whitespace-normal"
          : "items-center whitespace-nowrap"
      }`}
    >
      <AreaIcon
        area={area}
        class="size-3.5"
        style={{ color: `var(--area-${area})` }}
      />
      <span class="shrink-0 font-medium">{AREA_LABEL[area]}:</span>
      <span
        class={`text-muted-foreground ${hasText ? "break-words" : "font-data"}`}
      >
        {hasText ? children : fmtTotal(secs)}
      </span>
    </div>
  );
}
