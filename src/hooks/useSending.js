import { useEffect, useState } from "preact/hooks";

/* Estado global liviano de "enviando petición" para mostrarlo en los headers. */
export function emitSending(value) {
  window.dispatchEvent(new CustomEvent("tt:sending", { detail: Boolean(value) }));
}

export function useSending() {
  const [sending, setSending] = useState(false);
  useEffect(() => {
    const onChange = (e) => setSending(Boolean(e.detail));
    window.addEventListener("tt:sending", onChange);
    return () => window.removeEventListener("tt:sending", onChange);
  }, []);
  return sending;
}
