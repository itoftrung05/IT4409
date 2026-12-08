import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { transform } from 'esbuild';

const source = await readFile(new URL('./app.jsx', import.meta.url), 'utf8');
const { code } = await transform(source, { loader: 'jsx', target: 'es2022', sourcefile: 'app.jsx' });
await writeFile(new URL('./app.js', import.meta.url), code);

const vendor = new URL('./vendor/', import.meta.url);
await mkdir(vendor, { recursive: true });
const libraries = {
  'react.js': 'react/umd/react.production.min.js',
  'react-dom.js': 'react-dom/umd/react-dom.production.min.js',
  'axios.js': 'axios/dist/axios.min.js',
  'react-LICENSE': 'react/LICENSE',
  'react-dom-LICENSE': 'react-dom/LICENSE',
  'axios-LICENSE': 'axios/LICENSE',
};
for (const [filename, sourcePath] of Object.entries(libraries)) {
  await copyFile(new URL('../node_modules/' + sourcePath, import.meta.url), new URL(filename, vendor));
}
