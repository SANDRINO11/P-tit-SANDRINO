import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let cachedAppPromise: Promise<any> | null = null;

async function loadServerApp(): Promise<any> {
  try {
    const mod = await import('../server.js');
    return await mod.createServerApp();
  } catch (primaryErr) {
    const cwdServerPath = path.resolve(process.cwd(), 'server.js');
    if (fs.existsSync(cwdServerPath)) {
      const mod = await import(/* @vite-ignore */ pathToFileURL(cwdServerPath).href);
      return await mod.createServerApp();
    }
    throw primaryErr;
  }
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  try {
    if (!cachedAppPromise) {
      cachedAppPromise = loadServerApp().catch((err) => {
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
