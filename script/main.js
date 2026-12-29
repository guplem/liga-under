// First script: it proves that the Google side works, before the platform is built.
// The build replaces this file. It must keep:
//   - the scopes of appsscript.json (a new one needs a manual authorisation),
//   - the ADMIN_PASSWORD property, written by setAdminPassword().
// CONFIG comes from config.js, which the workflow writes and Git never holds.

const CHECK_TAB = 'Comprobación';
const MIN_PASSWORD_LENGTH = 10;
const HASH_ITERATIONS = 500;

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Liga UNDER')
    .addItem('1. Autorizar y comprobar', 'authorise')
    .addItem('2. Contraseña de administrador', 'setAdminPassword')
    .addToUi();
}

function authorise() {
  const result = checkSheets();
  ScriptApp.getProjectTriggers(); // Proves the triggers permission.
  const lines = Object.keys(result).map((name) => name + ': ' + (result[name] ? 'bien' : 'FALLA'));
  SpreadsheetApp.getUi().alert('Liga UNDER (' + CONFIG.environment + ')', lines.join('\n'), SpreadsheetApp.getUi().ButtonSet.OK);
}

function setAdminPassword() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.prompt(
    'Contraseña de administrador',
    'Escribe una de ' + MIN_PASSWORD_LENGTH + ' caracteres o más. Se verá en pantalla mientras la escribes.',
    ui.ButtonSet.OK_CANCEL
  );
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  const password = answer.getResponseText();
  if (password.length < MIN_PASSWORD_LENGTH) {
    ui.alert('Es demasiado corta. No se ha guardado.');
    return;
  }
  const salt = Utilities.getUuid() + Utilities.getUuid();
  const record = { v: 1, salt: salt, iterations: HASH_ITERATIONS, hash: hashPassword(password, salt, HASH_ITERATIONS) };
  PropertiesService.getScriptProperties().setProperty('ADMIN_PASSWORD', JSON.stringify(record));
  ui.alert('Guardada. Solo se guarda su huella, así que apúntala en tu gestor de contraseñas.');
}

// HMAC-SHA256, repeated: each round signs the hex text of the one before with the salt as the key.
function hashPassword(password, salt, iterations) {
  let value = password;
  for (let i = 0; i < iterations; i++) {
    value = Utilities.computeHmacSha256Signature(value, salt, Utilities.Charset.UTF_8)
      .map((byte) => ((byte + 256) % 256).toString(16).padStart(2, '0'))
      .join('');
  }
  return value;
}

// Writes the time in one cell of each Sheet and reads it back.
function checkSheets() {
  const ids = { privado: CONFIG.privateSheetId, publico: CONFIG.publicSheetId, csv: CONFIG.csvSheetId };
  const stamp = new Date().toISOString();
  const result = {};
  Object.keys(ids).forEach((name) => {
    try {
      const book = SpreadsheetApp.openById(ids[name]);
      const tab = book.getSheetByName(CHECK_TAB) || book.insertSheet(CHECK_TAB);
      tab.getRange('A1').setNumberFormat('@').setValue(stamp);
      SpreadsheetApp.flush();
      result[name] = tab.getRange('A1').getValue() === stamp;
    } catch (error) {
      console.error(name, error);
      result[name] = false;
    }
  });
  return result;
}

function doGet() {
  const lock = LockService.getScriptLock();
  let body;
  if (!lock.tryLock(10000)) {
    body = { ok: false, error: 'busy' };
  } else {
    try {
      const sheets = checkSheets();
      body = {
        ok: Object.keys(sheets).every((name) => sheets[name]),
        environment: CONFIG.environment,
        revision: CONFIG.revision,
        sheets: sheets,
        adminPassword: PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD') !== null,
      };
    } finally {
      lock.releaseLock();
    }
  }
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
