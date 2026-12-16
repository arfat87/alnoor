import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser } from 'playwright';

function findPlaywrightChromiumExecutables(): string[] {
  const candidates: string[] = [];
  const localAppData = process.env.LOCALAPPDATA;

  if (localAppData) {
    const msPlaywrightDir = path.join(localAppData, 'ms-playwright');
    if (fs.existsSync(msPlaywrightDir)) {
      const entries = fs.readdirSync(msPlaywrightDir, { withFileTypes: true });
      const chromiumDirs = entries
        .filter((e) => e.isDirectory() && e.name.startsWith('chromium'))
        .map((e) => e.name)
        .sort()
        .reverse();

      for (const dir of chromiumDirs) {
        const base = path.join(msPlaywrightDir, dir);
        const possibleSubpaths = [
          path.join(base, 'chrome-win', 'chrome.exe'),
          path.join(base, 'chrome-win64', 'chrome.exe'),
          path.join(base, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'),
          path.join(base, 'chrome-headless-shell-win32', 'chrome-headless-shell.exe'),
        ];
        for (const p of possibleSubpaths) {
          if (fs.existsSync(p)) {
            candidates.push(p);
          }
        }
      }
    }
  }

  const standardWindowsPaths = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ];

  for (const p of standardWindowsPaths) {
    if (fs.existsSync(p)) {
      candidates.push(p);
    }
  }

  return candidates;
}

export async function launchAlnoorBrowser(): Promise<Browser> {
  const launchArgs = ['--no-sandbox', '--disable-dev-shm-usage'];
  const errors: string[] = [];

  // 1. Try Playwright's default bundled Chromium
  try {
    return await chromium.launch({ headless: true, args: launchArgs });
  } catch (err) {
    errors.push(`default chromium: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 2. Try Edge / Chrome channels
  for (const channel of ['msedge', 'chrome'] as const) {
    try {
      return await chromium.launch({ headless: true, channel, args: launchArgs });
    } catch (err) {
      errors.push(`channel=${channel}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // 3. Scan %LOCALAPPDATA%\ms-playwright and standard Windows browser paths
  const executables = findPlaywrightChromiumExecutables();
  for (const executablePath of executables) {
    try {
      return await chromium.launch({ headless: true, executablePath, args: launchArgs });
    } catch (err) {
      errors.push(`executablePath=${executablePath}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  throw new Error(
    `Unable to launch Playwright Chromium/Edge/Chrome browser. Attempts:\n${errors.join('\n')}`
  );
}
