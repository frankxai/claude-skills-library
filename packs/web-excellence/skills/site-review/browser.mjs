// Finds the Playwright of the project being worked in. Kept apart so a host that
// brings its own browser can use the rest without this lookup.

export async function loadPlaywright() {
  for (const name of ['playwright', '@playwright/test', 'playwright-core']) {
    try { const m = await import(name); return m.chromium ?? m.default.chromium; } catch { /* try the next */ }
  }
  // NODE_PATH and global installs are invisible to import(); require() sees them.
  const { createRequire } = await import('node:module');
  const require = createRequire(`${process.cwd()}/x.js`);
  for (const name of ['playwright', '@playwright/test', 'playwright-core']) {
    try { return require(name).chromium; } catch { /* try the next */ }
  }
  throw new Error('Cannot review: Playwright is not available in this project (npm i -D playwright).');
}

/** Start Chromium. `PLAYWRIGHT_CHROMIUM_EXECUTABLE` picks a binary. */
export async function launch(options) {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  return (await loadPlaywright()).launch({ headless: true, ...options, ...(executablePath ? { executablePath } : {}) });
}
