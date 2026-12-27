import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

// Produce editor-ready bundles without credentials. No network or database calls.
const names = ['ngenius-create-payment', 'ngenius-payment-status', 'ngenius-webhook'];
const directory = resolve('tmp/ngenius-deploy');
await mkdir(directory, { recursive: true });
for (const name of names) {
  let source = await readFile(`supabase/functions/${name}/index.ts`, 'utf8');
  const modules = [...source.matchAll(/^import .* from '\.\.\/_shared\/(.+?)\.ts';\r?$/gm)];
  let shared = '';
  for (const match of modules) {
    shared += '\n' + (await readFile(`supabase/functions/_shared/${match[1]}.ts`, 'utf8')).replace(/^export /gm, '');
    source = source.replace(match[0], '');
  }
  // Imports stay at top; the remainder of shared module declarations are hoisted before serve.
  const imports = source.match(/^import .*;\r?$/gm) || [];
  for (const line of imports) source = source.replace(line, '');
  const bundle = imports.join('\n') + '\n' + shared + '\n' + source.trim() + '\n';
  const target = resolve(directory, `${name}.txt`);
  await writeFile(target, bundle, 'utf8');
  await writeFile(resolve(directory, `${name}.ts`), bundle, 'utf8');
  console.log(`${name}: ${Buffer.byteLength(bundle)} bytes; sha256 ${createHash('sha256').update(bundle).digest('hex')}`);
}
