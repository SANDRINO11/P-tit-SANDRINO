import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CANDIDATE_DIR = fs.existsSync(path.resolve(__dirname, 'package.json'))
  ? __dirname
  : path.resolve(__dirname, '..');

export const PROJECT_ROOT_DIR = fs.existsSync(path.resolve(process.cwd(), 'package.json'))
  ? process.cwd()
  : CANDIDATE_DIR;
export const IS_VERCEL_RUNTIME = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
export const DATA_ROOT_DIR = IS_VERCEL_RUNTIME
  ? path.resolve('/tmp', 'sandrino-data')
  : PROJECT_ROOT_DIR;

function ensureVercelDataRoot(): void {
  if (!IS_VERCEL_RUNTIME) return;
  try {
    if (!fs.existsSync(DATA_ROOT_DIR)) {
      fs.mkdirSync(DATA_ROOT_DIR, { recursive: true, mode: 0o700 });
    }
  } catch {
    // ignore if directory already exists or cannot be created
  }
}

export function resolveDataFilePath(fileName: string): string {
  const safeName = path.basename(fileName);
  if (!IS_VERCEL_RUNTIME) {
    return path.resolve(PROJECT_ROOT_DIR, safeName);
  }
  ensureVercelDataRoot();
  const runtimePath = path.resolve(DATA_ROOT_DIR, safeName);
  if (!fs.existsSync(runtimePath)) {
    const seedPath = path.resolve(PROJECT_ROOT_DIR, safeName);
    if (fs.existsSync(seedPath)) {
      try {
        fs.copyFileSync(seedPath, runtimePath);
      } catch {
        // non-fatal
      }
    }
  }
  return runtimePath;
}

export function resolveDataDirPath(dirName: string): string {
  const safeDir = path.basename(dirName);
  if (!IS_VERCEL_RUNTIME) {
    return path.resolve(PROJECT_ROOT_DIR, safeDir);
  }
  ensureVercelDataRoot();
  const runtimeDir = path.resolve(DATA_ROOT_DIR, safeDir);
  if (!fs.existsSync(runtimeDir)) {
    try {
      fs.mkdirSync(runtimeDir, { recursive: true, mode: 0o700 });
      const seedDir = path.resolve(PROJECT_ROOT_DIR, safeDir);
      if (fs.existsSync(seedDir)) {
        for (const entry of fs.readdirSync(seedDir)) {
          const src = path.join(seedDir, entry);
          const dst = path.join(runtimeDir, entry);
          try {
            if (fs.statSync(src).isFile()) {
              fs.copyFileSync(src, dst);
            }
          } catch {
            // non-fatal
          }
        }
      }
    } catch {
      // non-fatal
    }
  }
  return runtimeDir;
}
