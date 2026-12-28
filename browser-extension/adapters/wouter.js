import { useContext } from 'preact/hooks';
import { PopupRouterContext } from '../router-context.js';

// useLocation / useSearch mínimos para Graph.jsx, respaldados por el estado
// en memoria del popup (sin history ni cambiar la URL del documento).
export function useLocation() {
  const { location, navigate } = useContext(PopupRouterContext);
  return [location, navigate];
}

export function useSearch() {
  const { search } = useContext(PopupRouterContext);
  return search;
}
