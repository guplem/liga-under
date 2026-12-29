// Step 4: what to pay. It can be copied into the bank and printed.
import { useState } from 'preact/hooks';
import { euros } from '../ui/i18n.ts';
import { Icon } from '../ui/Icon.tsx';
import type { Existing } from './draft.ts';
import { registrationTexts } from './texts.ts';

export function Payment({ club, more }: { club: Existing; more(): void }) {
  const t = registrationTexts();
  const { payment } = club;
  const later = payment.competitors > payment.added;
  const [copied, setCopied] = useState('');
  const copy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch { return; /* The value stays on the screen to select. */ }
    setCopied(key);
    setTimeout(() => setCopied((now) => (now === key ? '' : now)), 3000);
  };
  const rows: [string, string, string][] = [
    ['competitors', t.competitors, String(payment.added)],
    ['total', later ? t.addedAmount : t.totalLabel, euros(payment.addedAmount)],
    ['account', t.account, payment.account],
    ['holder', t.holder, payment.account && payment.holder],
    ['concept', t.concept, payment.concept],
  ];
  return (
    <section class="stack">
      <p class="note note--ok" role="status">{t.done}: <strong>{club.name}</strong></p>
      <h2>{t.pay}</h2>
      <p class="reg-amount num">{later && <span>{t.addedAmount}</span>}{euros(payment.addedAmount)}</p>
      {later && <p class="muted">{t.clubTotal(payment.competitors, euros(payment.total))}</p>}
      <dl class="reg-pay">
        {rows.map(([key, label, value]) => value && (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{value}</dd>
            <button type="button" class="link-button no-print" aria-live="polite" onClick={() => void copy(key, value)}>
              <Icon name={copied === key ? 'check' : 'copy'} />{copied === key ? t.copied : t.copy}<span class="hidden-text"> {label}</span>
            </button>
          </div>
        ))}
      </dl>
      {!payment.account && <p class="note">{t.noAccount}</p>}
      <div class="row no-print">
        <button type="button" class="button" onClick={() => window.print()}><Icon name="print" />{t.print}</button>
        <button type="button" class="button button--second" onClick={more}><Icon name="plus" />{t.more}</button>
      </div>
      <h3>{t.registeredList}</h3>
      <ul class="reg-list">{club.competitors.map((person, i) => <li key={i}><span><strong>{person.name} {person.surname}</strong> <span class="muted">{person.weightLabel} kg · {t.levelShort(person.level)}</span></span></li>)}</ul>
    </section>
  );
}
