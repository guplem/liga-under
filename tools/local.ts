// Everything on this computer: the built pages and the real script, over a Google made of memory.
import { createGoogle } from '../script/testing/google.ts';
import { serve } from './server.ts';

export const LOCAL_PASSWORD = 'solo-en-este-ordenador';
/** `slow`: ms for each request, one after another, as the lock of the real script does. */
export async function startLocal(folder = process.env.SITE_DIR || 'dist/site', port = 0, slow = 0) {
  const google = createGoogle();
  google.setAdminPassword(LOCAL_PASSWORD);
  google.health(); // The first visit prepares the tabs.
  let line = Promise.resolve();
  const exec = (body: string) => {
    if (!slow || !body.includes('"bout.save"')) return google.exec(body);
    const answer = line.then(() => new Promise((done) => setTimeout(done, slow))).then(() => google.exec(body));
    line = answer.then(() => undefined);
    return answer;
  };
  const { url, server } = await serve(folder, { tabs: () => google.publicTabs(), exec }, port);
  return { google, url, close: () => server.close() };
}

if (import.meta.main) {
  const { url } = await startLocal(undefined, Number(process.env.PORT ?? 4173));
  console.log(`${url}  Panel: ${url}admin/ with the password "${LOCAL_PASSWORD}". Test data is in Ajustes.`);
}
