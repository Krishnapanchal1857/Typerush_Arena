import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/typerush.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
