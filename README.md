# Liga UNDER

Registration, draw, referee desk and live results of the Liga UNDER, a taekwondo league for cadets and juniors.

- **Site:** https://triunitystudios.com/liga-under/ (`inscripcion/` for the clubs, `admin/` for the organiser, `mesa/` for the referees)
- **Test environment, with invented people:** https://triunitystudios.com/liga-under/test/
- **First edition:** https://triunitystudios.com/web-projects/liga-under-tkd/

GitHub Pages shows the site, Google Sheets holds the data, and one Google Apps Script is the only writer.

## On your computer

`npm ci`, then `npm run dev`: everything runs with a Google made of memory. Checks: `npm run types`, `npm test`, `npm run build`, `npm run e2e`.

## Documents

| | |
| --- | --- |
| [Guide for the organiser](docs/guia-steve.md) (Spanish) | Before, during and after the event |
| [Sheet for the referees](https://triunitystudios.com/liga-under/hoja-arbitros.html) (Spanish) | One page, to print |
| [How to recover](docs/recovery.md) | When something fails, and how to renew the key of Google |
| [How to change a rule](docs/change-a-rule.md) | One place for each rule |
| [Decisions](docs/decisions.md), [Design](docs/design.md), [Specification](docs/spec.md) | Why it is like this |
