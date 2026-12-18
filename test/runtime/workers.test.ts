// Motor de estatic:worker_threads (#445): las pruebas C++ con ThreadSanitizer y
// con AddressSanitizer (que incluye fugas).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=join(import.meta.dirname,'../..'),uv=join(root,'build/libs/libuv');
const include=existsSync(uv+'/include/uv.h')?['-I'+uv+'/include']:[];
const library=existsSync(uv+'/lib/libuv.a')?uv+'/lib/libuv.a':'-luv';
for(const sanitizer of ['thread','address'])test('motor de workers con -fsanitize='+sanitizer,()=>{
 const directory=mkdtempSync(join(tmpdir(),'etsc-workers-'));
 try{
  const binary=join(directory,'workers');
  const built=spawnSync(process.env.CXX??'g++',['-std=c++20','-g','-O1','-pthread','-fno-exceptions','-fsanitize='+sanitizer,'-I'+root,...include,
   'test/runtime/worker_runtime.cpp','runtime/runtime_ets_libuv.cpp','runtime/runtime_ets_net_libuv.cpp',library,'-ldl','-lrt','-o',binary],{cwd:root,encoding:'utf8'});
  assert.equal(built.status,0,built.stderr);
  const run=spawnSync(binary,[],{encoding:'utf8',timeout:120000});
  assert.equal(run.status,0,run.stdout+run.stderr);assert.match(run.stdout,/workers ok/);
 }finally{rmSync(directory,{recursive:true,force:true});}
});
