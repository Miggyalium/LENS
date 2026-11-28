import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
mkdirSync(path.join(root, 'build'), { recursive: true });
const native = process.argv.includes('--native');
const compiler = native ? (process.env.CXX || 'g++') : (process.env.EMXX || 'em++');
const args = native
  ? ['-std=c++17', '-Wall', '-Wextra', 'core/lens.cpp', 'core/tests/core_tests.cpp', '-o', `build/core-tests${process.platform === 'win32' ? '.exe' : ''}`]
  : ['-std=c++17', '-O2', '--bind', 'core/lens.cpp', 'core/bindings.cpp', '-sMODULARIZE=1', '-sEXPORT_ES6=1', '-sENVIRONMENT=web,node', '-sALLOW_MEMORY_GROWTH=1', '-sFILESYSTEM=0', '-o', 'build/lens.mjs'];
const result = spawnSync(compiler, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
if (result.error) console.error(result.error.message);
if (result.status !== 0) process.exit(result.status || 1);
if (native) {
  const test = spawnSync(path.join(root, `build/core-tests${process.platform === 'win32' ? '.exe' : ''}`), [], { stdio: 'inherit' });
  process.exit(test.status || 0);
}
console.log('C++ core compiled to build/lens.mjs and build/lens.wasm');
