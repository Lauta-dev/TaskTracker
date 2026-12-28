import { createContext } from 'preact';

// Enrutado en memoria para el carrusel mensual de Graph, sin URL del popup.
export const PopupRouterContext = createContext({
  location: '/',
  search: '',
  navigate: () => {},
});
