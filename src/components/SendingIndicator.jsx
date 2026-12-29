import sendingKnight from "../assets/sending-knight.webp";

export function SendingIndicator({ sending }) {
  if (!sending) return null;
  return (
    <img
      src={sendingKnight}
      alt="Enviando petición"
      title="Enviando petición"
      class="size-9 shrink-0 select-none object-contain mix-blend-screen"
      decoding="async"
    />
  );
}
