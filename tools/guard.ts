// Stops a merge that would break what nobody can repair without the owner.
import { existsSync, readFileSync } from 'node:fs';

const fail = (text: string): never => { console.error(text); process.exit(1); };
const SCOPES = ['spreadsheets', 'script.container.ui', 'script.scriptapp'].map((name) => `https://www.googleapis.com/auth/${name}`);
const manifest = JSON.parse(readFileSync('dist/script/appsscript.json', 'utf8')) as { oauthScopes: string[]; webapp: { executeAs: string; access: string } };
if (manifest.oauthScopes.join() !== SCOPES.join()) fail('The scopes of the script changed: the owner would have to authorise it again.');
if (manifest.webapp.executeAs !== 'USER_DEPLOYING' || manifest.webapp.access !== 'ANYONE_ANONYMOUS') fail('The access of the script changed.');
for (const page of ['privacy.html', 'terms.html']) {
  if (!existsSync(`dist/site/${page}`) || !readFileSync(`dist/site/${page}`, 'utf8').includes('Liga UNDER deploy')) fail(`${page} must stay: Google asks for it.`);
}
const script = readFileSync('dist/script/main.js', 'utf8');
for (const service of ['DriveApp', 'UrlFetchApp', 'MailApp', 'GmailApp', 'getActiveUser']) if (script.includes(service)) fail(`${service} needs a scope that the script does not have.`);
console.log('Scopes, access and pages are in place.');
