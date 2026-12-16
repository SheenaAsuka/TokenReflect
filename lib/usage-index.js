// Private to the worker. File paths and per-request digests never leave it.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { consumeUsage, foldUsage, localDayKey, rowsFromBytes, scanZstdFrames, selectSessionArtifact } from './usage-history.js';

function* artifacts(dir, depth=0) {
  let list;
  try { list=fs.readdirSync(dir,{withFileTypes:true}); }
  catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return;
    throw e;
  }
  const artifact=selectSessionArtifact(list,dir);
  if (artifact) yield artifact;
  if (depth < 3) for (const item of list) {
    if (item.isDirectory()) yield* artifacts(path.join(dir,item.name),depth+1);
  }
}

function bytes(fd,start,end) {
  const buffer=Buffer.allocUnsafe(end-start);
  let i=0;
  while (i<buffer.length) {
    const n=fs.readSync(fd,buffer,i,buffer.length-i,start+i);
    if (!n) throw Error('Artifact changed during read');
    i+=n;
  }
  return buffer;
}

// DSH appends independent batches. Check the file identity and both ends of
// the old extent before resuming, so replacement or truncation resets it.
function boundary(fd,length) {
  const hash=createHash('sha256');
  hash.update(bytes(fd,0,Math.min(length,512)));
  if (length>512) hash.update(bytes(fd,Math.max(512,length-512),length));
  return hash.digest('hex');
}

function load(artifact,previous,stats) {
  const {file,compressed}=artifact;
  const stat=fs.statSync(file,{bigint:true});
  const size=Number(stat.size);
  const identity=[stat.dev,stat.ino,stat.birthtimeNs].join(':');
  const version=[identity,stat.mtimeNs,stat.ctimeNs,size].join(':');
  if (version===previous?.version) return previous;
  const fd=fs.openSync(file,'r');
  try {
    const append=previous?.identity===identity && size>previous.size && previous.offset!==null &&
      boundary(fd,previous.size)===previous.edge;
    const offset=append ? previous.offset : 0;
    const buf=bytes(fd,offset,size);
    const edge=boundary(fd,size);
    const frames=compressed ? scanZstdFrames(buf) : undefined;
    // Re-read a partial zstd frame from its start next time. A raw file whose
    // final row is unterminated may still be valid; reparse it on the next edit.
    const next=compressed ? offset+(frames.at(-1)?.end ?? 0) :
      (!size || buf.at(-1)===10 ? size : null);
    stats.filesRead++;
    stats.payloadBytes+=buf.length;
    const state=consumeUsage(rowsFromBytes(buf,compressed,frames),append?previous.state:undefined);
    return {version,identity,size,edge,offset:next,state};
  } finally { fs.closeSync(fd); }
}

export function createUsageIndex(root) {
  let files=new Map(),day;
  return function update(now=Date.now()) {
    const today=localDayKey(now);
    const stats={filesRead:0,payloadBytes:0};
    const next=new Map();
    let changed=today!==day;
    // Resolve the winning generation on every pass. No old contribution
    // survives a migration, removal, rewrite, or an adapter switching source.
    for (const artifact of artifacts(root)) {
      const previous=files.get(artifact.file);
      try {
        const record=load(artifact,previous,stats);
        next.set(artifact.file,record);
        if (record!==previous) changed=true;
      } catch (err) {
        if (err.code && err.code!=='ENOENT') throw err;
        // A partial/corrupt artifact must not erase the last valid counters.
        if (previous) next.set(artifact.file,previous);
      }
    }
    if (!changed && next.size===files.size) return {entries:null,stats};
    const buckets=new Map(),seen=new Set();
    for (const record of next.values()) foldUsage(record.state,buckets,seen,today);
    files=next;
    day=today;
    return {entries:[...buckets],stats};
  };
}
