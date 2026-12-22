import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// True when node was started on this module. Compares real paths, because a plugin folder can be
// reached through a link or, on Windows, with different letter case.
export function isMain(moduleUrl) {
  try {
    return realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}
