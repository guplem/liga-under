// The steps of the script deployment that need more than a command. Used only by .github/workflows/script.yml.
import { createHmac, randomBytes } from 'node:crypto';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import type { Health } from '../shared/api.ts';

const need = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing`);
  return value;
};
const build = readFileSync('dist/script/build.txt', 'utf8').trim();

async function health(): Promise<Partial<Health>> {
  const answer = await fetch(`https://script.google.com/macros/s/${need('DEPLOYMENT_ID')}/exec`, { signal: AbortSignal.timeout(90_000) });
  try { return JSON.parse(await answer.text()) as Health; } catch { return {}; } // Google answers with a page when it fails.
}

/** The format of `hashPassword` in the script. */
function passwordRecord(password: string) {
  const salt = randomBytes(24).toString('hex');
  let hash = password;
  for (let i = 0; i < 500; i++) hash = createHmac('sha256', salt).update(hash).digest('hex');
  return { v: 1, salt, iterations: 500, hash };
}

const step = process.argv[2];
if (step === 'need') {
  const now = await health();
  const upload = process.env.FORCE === 'true' || now.build !== build;
  console.log(`Published: ${now.build ?? 'unknown'}. This version: ${build}. ${upload ? 'Uploading.' : 'Nothing to upload.'}`);
  appendFileSync(need('GITHUB_OUTPUT'), `upload=${upload}\n`);
} else if (step === 'config') {
  const environment = need('ENVIRONMENT');
  const password = environment === 'TEST' ? process.env.TEST_PASSWORD : '';
  const config = {
    environment, revision: need('REVISION_REF').slice(0, 7), build,
    privateSheetId: need('PRIVATE_SHEET_ID'), publicSheetId: need('PUBLIC_SHEET_ID'), csvSheetId: need('CSV_SHEET_ID'),
    ...(password ? { testLogin: passwordRecord(password) } : {}),
  };
  writeFileSync('dist/script/config.js', `const CONFIG = ${JSON.stringify(config)};\n`, { mode: 0o600 });
} else if (step === 'wait') {
  for (let turn = 0; ; turn++) {
    const now = await health().catch(() => ({}) as Partial<Health>);
    if (now.build === build && now.ok && now.environment === need('ENVIRONMENT')) {
      console.log('The address answers with this version:', JSON.stringify(now));
      break;
    }
    if (turn > 20) throw new Error(`The address still answers ${JSON.stringify(now)}`);
    await new Promise((done) => setTimeout(done, 5000));
  }
} else throw new Error('need, config or wait');
