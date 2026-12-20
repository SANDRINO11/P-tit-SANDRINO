self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const names = await caches.keys();
        await Promise.all(names.map((name) => caches.delete(name)));
      } catch (_err) {
        // ignore cache errors
      }
      try {
        await self.registration.unregister();
      } catch (_err) {
        // ignore unregister errors
      }
      try {
        const windowClients = await self.clients.matchAll({ type: 'window' });
        for (const client of windowClients) {
          client.navigate(client.url);
        }
      } catch (_err) {
        // ignore navigation errors
      }
    })()
  );
});
