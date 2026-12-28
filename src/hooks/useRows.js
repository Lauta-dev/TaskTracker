import { useEffect, useState } from "preact/hooks";
import { getRows } from "../api.js";

/* Caché por mes: permite previsualizar los meses vecinos en el carrusel y
   evitar el parpadeo de esqueletos al cambiar de mes. */
const cache = new Map();

export function cachedRows(month) {
  return month ? cache.get(month) ?? null : null;
}

/** Carga un mes en segundo plano (si no está en caché). */
export function prefetchRows(month) {
  if (!month || cache.has(month)) return Promise.resolve(false);
  return getRows(month)
    .then((res) => {
      cache.set(month, res.rows);
      return true;
    })
    .catch(() => false);
}

/** Filas de un mes ("YYYY-MM") o de todos (null). */
export function useRows(month) {
  const [state, setState] = useState(() => ({
    month,
    rows: cachedRows(month),
    live: true,
    error: "",
  }));
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    // Si ya hay datos de ese mes, se muestran al instante y se refrescan.
    setState((s) =>
      s.month === month
        ? s
        : { month, rows: cachedRows(month), live: true, error: "" },
    );
    getRows(month).then((res) => {
      if (!alive) return;
      if (month) cache.set(month, res.rows);
      setState({ month, rows: res.rows, live: res.live, error: res.error });
    }).catch((e) => {
      if (!alive) return;
      setState({
        month,
        rows: [],
        live: false,
        error: e?.message || "error de red",
      });
    });
    return () => {
      alive = false;
    };
  }, [month, tick]);

  useEffect(() => {
    // Un guardado avisa y se refetchea (ej. modal de EntryForm).
    const onSaved = () => setTick((t) => t + 1);
    window.addEventListener("tt:rows", onSaved);
    return () => window.removeEventListener("tt:rows", onSaved);
  }, []);

  const sameMonth = state.month === month;

  // Fuerza refetch.
  const retry = () => setTick((t) => t + 1);

  return {
    rows: sameMonth ? state.rows : cachedRows(month),
    live: sameMonth ? state.live : true,
    error: sameMonth ? state.error : "",
    retry,
  };
}
