import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const files=['build/lens.wasm','build/lens.mjs'];
const before=files.map(f=>readFileSync(f));
execFileSync(process.execPath,['scripts/build.mjs'],{stdio:'inherit'});
for(const [i,f] of files.entries())assert.ok(readFileSync(f).equals(before[i]),f+' differs from the pre-build artifact');
console.log('PASS fresh WASM and glue are byte-identical');

