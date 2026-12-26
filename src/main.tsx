import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/sofia-sans';
import 'leaflet/dist/leaflet.css';
import './estilos.css';
import { App } from './App.tsx';

createRoot(document.getElementById('raiz')!).render(<StrictMode><App /></StrictMode>);
