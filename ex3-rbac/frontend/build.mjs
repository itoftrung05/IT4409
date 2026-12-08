import { readFile, writeFile } from 'node:fs/promises';
import { transform } from 'esbuild';

const source = await readFile(new URL('./app.jsx', import.meta.url), 'utf8');
const { code } = await transform(source, { loader: 'jsx', target: 'es2022', sourcefile: 'app.jsx' });
await writeFile(new URL('./app.js', import.meta.url), code);
