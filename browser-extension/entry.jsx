import { render } from 'preact';
import '/src/index.css';
import './styles.css';
import { PopupApp } from './PopupApp.jsx';

// Entry propio de la extensión: reemplaza /src/main.jsx en memoria.
// No registra service worker ni toca localStorage/PWA.
render(<PopupApp />, document.getElementById('app'));
