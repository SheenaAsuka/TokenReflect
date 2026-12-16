// One index per active profile. Only aggregate counters cross the thread boundary.
import fs from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { parentPort, workerData } from 'node:worker_threads';
import { createUsageIndex } from './usage-index.js';

const root = workerData.sessionRoot;
const update = createUsageIndex(root);
let watcher, timer, last;

function startWatching() {
  if (watcher) return;
  try {
    watcher = fs.watch(root, {recursive:true}, () => {
      // A burst of writes should not trigger a scan for every stream chunk.
      timer ??= setTimeout(() => {
        timer = null;
        parentPort.postMessage({dirty:true});
      }, 120);
    });
    watcher.on('error', () => {
      watcher.close();
      watcher = null;
    });
  } catch {
    // On unsupported file systems (or before the first session), live reads
    // still reconcile the directory. Retry subscription on the next pass.
  }
}

parentPort.on('message', ({watch}) => {
  try {
    if (watch) startWatching();
    const {entries}=update();
    // Tool output and ordinary streaming text do not affect the visible bill.
    const changed=entries && !isDeepStrictEqual(last,entries);
    if (changed) last=entries;
    parentPort.postMessage({ok:true,entries:changed ? entries : null});
  } catch {
    parentPort.postMessage({ok:false});
  }
});
