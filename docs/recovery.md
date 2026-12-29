# How to recover

Production: https://triunitystudios.com/liga-under/. Test: the same address with `test/`. All the workflows are in the tab *Actions* of the repository.

| What you see | What to do |
| --- | --- |
| A new version broke something | Run **Go back**. It puts the version before in production, script and site. The Sheet does not change. |
| A deployment stopped with an error of GitHub, such as "No artifacts named" | Open the run and press *Re-run failed jobs*. Production keeps the version that it had. |
| The event is in 2 days | Set the repository variable `FREEZE_PRODUCTION` to `on`. Merges then stop at the test environment. **Deploy**, run by hand, still changes production. |
| The page says "Sin conexión con los resultados" to everybody | Google limits the readers for some minutes. The pages wait longer and keep the last data. The desks keep saving. Nothing to do. |
| Results do not reach the public page | Panel, *Resumen*: "copia pública pendiente". Press *Copiar ahora*. The script also tries every 5 minutes. |
| The site shows an old value | A cell has a wrong value. The panel shows the exact cell. Correct it in the private Sheet. |
| A wrong result, absence or deletion | Panel, *Registro*, *Deshacer*. |
| A tab, a header or a dropdown was deleted | In the private Sheet: *File, Version history*. The script repairs missing headers with its next setup step. |
| The internet of the hall fails | The desks keep working and say "Sin enviar". Do not close those pages. They send by themselves later. |
| Everything fails | Print the list of each tatami beforehand (desk, *Imprimir*). Write on paper, and enter the results later. |

## Renew the key of Google

`CLASPRC_JSON` lets GitHub upload the script. If it stops working, the site and the results keep working: only new versions cannot be uploaded.

1. On a computer with Node: `npx @google/clasp@3.4.1 login`, with the Google account that owns the Sheets and with the same OAuth client as the first time.
2. Copy the whole file `.clasprc.json` of your home folder into the GitHub secret `CLASPRC_JSON`.
3. Run **Weekly check**.

## The test trial fails

Production did not change. Read the last lines of the job *trial*. `bad-password`: make a new `E2E_PASSWORD_TEST` secret and run **Deploy** with *force*. `no answer`: Google was slow, so run the failed jobs again.

## Production does not answer

Open the address of the script (variable `DEPLOYMENT_ID_PRODUCTION`) in a browser. A page that asks for permission means that the scopes or the authorisation changed: the owner opens the private Sheet, menu *Liga UNDER*, *Autorizar*. Never make a new deployment: the pages know only this address.

## 150 of 200 saved versions

Google keeps 200 versions of a script. Open the script from the private Sheet (*Extensions, Apps Script*), *Project history*, and delete old versions.
