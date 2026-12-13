import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';

test('Whisper worker loads a self-contained browser runtime without unresolved package imports',async()=>{
 const worker=await readFile(new URL('../assets/whisper-worker.mjs',import.meta.url),'utf8');
 const match=worker.match(/await import\('\.\/whisper\/([^']+)'\)/);
 assert(match,'Runtime loading must happen inside the worker error handler');
 const filename=new URL(`../node_modules/@huggingface/transformers/dist/${match[1]}`,import.meta.url).pathname;
 const dependencies=JSON.parse(execFileSync(process.execPath,['--experimental-vm-modules','--input-type=module','-e',"import {SourceTextModule} from 'node:vm';import {readFileSync} from 'node:fs';const module=new SourceTextModule(readFileSync(process.argv[1],'utf8'));console.log(JSON.stringify(module.dependencySpecifiers));",filename],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
 assert.deepEqual(dependencies,[],'Native browser workers cannot resolve bare npm package imports');
 const build=await readFile(new URL('../scripts/build-static.mjs',import.meta.url),'utf8');
 assert(build.includes(`'${match[1]}'`),'Build must publish the exact runtime imported by the worker');
});
