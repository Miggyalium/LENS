import { spawnSync } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
mkdirSync(path.join(root, 'build'), { recursive: true });
const native = process.argv.includes('--native');
let compiler = native ? (process.env.CXX || 'g++') : (process.env.EMXX || 'em++');
let args = native
  ? ['-std=c++17', '-Wall', '-Wextra', 'core/lens.cpp', 'core/tests/core_tests.cpp', '-o', `build/core-tests${process.platform === 'win32' ? '.exe' : ''}`]
  : ['-std=c++17', '-O2', '--bind', 'core/lens.cpp', 'core/bindings.cpp', '-sDYNAMIC_EXECUTION=0', '-sMODULARIZE=1', '-sEXPORT_ES6=1', '-sENVIRONMENT=web,node', '-sALLOW_MEMORY_GROWTH=1', '-sFILESYSTEM=0', '-o', 'build/lens.mjs'];
if (!native && process.platform === 'win32') {
  const bat = compiler.endsWith('.bat') ? compiler : (process.env.PATH || '').split(path.delimiter)
    .map(dir => path.join(dir, 'em++.bat')).find(existsSync);
  if (bat) {
    compiler = process.env.EMSDK_PYTHON || 'python';
    args = [bat.replace(/\.bat$/i, '.py'), ...args];
  }
}
const result = spawnSync(compiler, args, { cwd: root, stdio: 'inherit' });
if (result.error) console.error(result.error.message);
if (result.status !== 0) process.exit(result.status || 1);
if (native) {
  const test = spawnSync(path.join(root, `build/core-tests${process.platform === 'win32' ? '.exe' : ''}`), [], { stdio: 'inherit' });
  process.exit(test.status || 0);
}
console.log('C++ core compiled to build/lens.mjs and build/lens.wasm');

