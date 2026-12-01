import { readFile, mkdir, writeFile } from 'node:fs/promises';
import ts from 'typescript';
const root = new URL('../',import.meta.url);
const cache = new URL('.cache/example/',root);
await mkdir(cache,{recursive:true});
for(const name of ['theme','example']) {
  const source = await readFile(new URL(`src/core/${name}.ts`,root),'utf8');
  const output = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replace("from './theme'","from './theme.mjs'");
  await writeFile(new URL(`${name}.mjs`,cache),output);
}
const {exampleTemplate} = await import(new URL('example.mjs',cache));
const {parseTemplate} = await import(new URL('dist/index.js',root));
await writeFile(new URL('examples/feedback.json',root),JSON.stringify(parseTemplate(exampleTemplate),null,2)+'\n');
console.log('Updated examples/feedback.json');
