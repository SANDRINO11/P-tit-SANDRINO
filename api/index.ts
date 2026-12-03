import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServerApp } from '../server';

let cachedAppPromise: ReturnType<typeof createServerApp> | null = null;

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  if (!cachedAppPromise) {
    cachedAppPromise = createServerApp().catch((err) => {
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
}
