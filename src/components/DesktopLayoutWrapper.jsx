import { DesktopLayout } from "./DesktopLayout.jsx";

/** Envolvente de DesktopLayout: añade el padding/margin uniforme alrededor
 * del layout completo. DesktopLayout solo se encarga del gap entre columnas. */
export function DesktopLayoutWrapper({ month, onAdd, onEdit }) {
  return (
    <div class="w-full p-4">
      <DesktopLayout month={month} onAdd={onAdd} onEdit={onEdit} />
    </div>
  );
}