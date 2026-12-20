import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then(async (registrations) => {
      const hadSw = registrations.length > 0;
      await Promise.all(registrations.map((r) => r.unregister().catch(() => false)));
      if ('caches' in window) {
        const names = await caches.keys().catch(() => []);
        await Promise.all(names.map((n) => caches.delete(n).catch(() => false)));
      }
      if (hadSw && !sessionStorage.getItem('sandrino_sw_cleared')) {
        sessionStorage.setItem('sandrino_sw_cleared', '1');
        window.location.reload();
      }
    })
    .catch(() => {});
}

createRoot(document.getElementById('root')!).render(<App />);
