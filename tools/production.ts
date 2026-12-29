// Production answers, with this version. It only reads.
import { readFileSync } from 'node:fs';
import type { Health } from '../shared/api.ts';
import { sheetReader } from '../site/src/data/publicSheet.ts';

const SITE = 'https://triunitystudios.com/liga-under/';
const build = readFileSync('dist/script/build.txt', 'utf8').trim();
const health = await (await fetch(process.env.SCRIPT_URL!)).json() as Health;
if (!health.ok || health.environment !== 'PRODUCTION' || health.build !== build) throw new Error(`The script answers ${JSON.stringify(health)} and this version is ${build}`);
await sheetReader(process.env.SHEET_URL!).event();
for (const path of ['', 'inscripcion/', 'admin/', 'mesa/', 'privacy.html', 'terms.html', 'privacidad.html', 'test/']) {
  const answer = await fetch(SITE + path);
  if (!answer.ok) throw new Error(`${path} answers ${answer.status}`);
}
console.log('Production works:', JSON.stringify(health));
