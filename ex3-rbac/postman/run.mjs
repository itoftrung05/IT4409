import newman from 'newman';
import { readFile } from 'node:fs/promises';

const collection = JSON.parse(await readFile(new URL('./Ex3-RBAC.postman_collection.json', import.meta.url), 'utf8'));
const { ADMIN_EMAIL, ADMIN_PASSWORD, DEMO_PASSWORD, API_BASE_URL, PORT } = process.env;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !DEMO_PASSWORD) {
  console.error('Cần ADMIN_EMAIL, ADMIN_PASSWORD và DEMO_PASSWORD của CSDL kiểm thử trong môi trường.');
  process.exitCode = 1;
} else {
  const envVar = [
    { key: 'base_url', value: API_BASE_URL ?? 'http://127.0.0.1:' + (PORT ?? 3001) + '/api/v1' },
    { key: 'admin_email', value: ADMIN_EMAIL },
    { key: 'admin_password', value: ADMIN_PASSWORD },
    { key: 'demo_password', value: DEMO_PASSWORD },
  ];
  const result = await new Promise((resolve, reject) => {
    newman.run({ collection, envVar, reporters: 'cli' }, (error, summary) => {
      if (error) reject(error);
      else resolve(summary);
    });
  });
  if (result.run.failures.length) process.exitCode = 1;
}
