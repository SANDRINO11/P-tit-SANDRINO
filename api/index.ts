import type { IncomingMessage, ServerResponse } from 'node:http';

let cachedAppPromise: Promise<any> | null = null;

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  try {
    if (!cachedAppPromise) {
      cachedAppPromise = import('../server.js')
        .then((mod) => mod.createServerApp())
        .catch((err) => {
          cachedAppPromise = null;
          throw err;
        });
    }
    const app = await cachedAppPromise;
    await new Promise<void>((resolve, reject) => {
      res.once('finish', resolve);
      res.once('close', resolve);
      res.once('error', reject);
      app(req as any, res as any);
    });
  } catch (err: any) {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          ok: false,
          error: `Erreur serveur API : ${err?.message || 'Initialisation impossible.'}`,
        })
      );
    }
  }
}
