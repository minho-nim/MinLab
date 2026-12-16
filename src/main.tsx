import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (window.parent !== window && window.name === "minlab-archive") {
  document.documentElement.classList.add("room-archive");
}

createRoot(document.getElementById('root')!).render(<App />);
