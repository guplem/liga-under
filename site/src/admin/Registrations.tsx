// The clubs and their people: entries, money and everything that Steve corrects by hand.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Change, Versioned } from '../../../shared/api.ts';
import { AGES, BELTS, LEVELS, SEXES, ageOf, fullName, type Club, type Competitor } from '../../../shared/model.ts';
import { matches, whatsappLink } from '../../../shared/text.ts';
import { euros } from '../ui/i18n.ts';
import { Icon } from '../ui/Icon.tsx';
import { words } from '../ui/words.ts';
import { clubMoney, joinClubs, toCsv } from './clubs.ts';
import { confirm } from './Confirm.tsx';
import { explain } from './explain.ts';
import { ask, changeOf, run, state } from './store.ts';
import { adminTexts } from './texts.ts';

const save = (summary: string, changes: () => Change[]) => {
  const t = adminTexts();
  return run({ busy: t.saving, done: t.saved, explain }, () => ask('admin.save', { changes: changes(), summary: summary.slice(0, 300) }));
};
const weightName = (id: string): string => {
  const weight = state.value!.weights.find((item) => item.id === id);
  return weight ? `${words().ages[weight.age]} ${weight.label} kg` : id;
};

function Field({ label, children }: { label: string; children: ComponentChildren }) {
  return <label class="field"><span>{label}</span>{children}</label>;
}

function Buttons({ onCancel, action }: { onCancel(): void; action?: string }) {
  const t = adminTexts();
  return (
    <div class="row">
      <button type="submit" class="button">{action ?? t.save}</button>
      <button type="button" class="button button--second" onClick={onCancel}>{t.cancel}</button>
    </div>
  );
}

function ClubForm({ club, onDone }: { club?: Versioned<Club>; onDone(): void }) {
  const r = adminTexts().reg;
  const [draft, setDraft] = useState({ name: club?.name ?? '', contact: club?.contact ?? '', phone: club?.phone ?? '', email: club?.email ?? '', notes: club?.notes ?? '' });
  const input = (key: keyof typeof draft, label: string, type = 'text', more: object = {}) => (
    <Field label={label}><input type={type as 'text'} value={draft[key]} onInput={(event) => setDraft({ ...draft, [key]: event.currentTarget.value })} {...more} /></Field>
  );
  async function submit(event: Event) {
    event.preventDefault();
    const record = { id: '', paid: 0, test: false, createdAt: '', ...club, ...draft };
    const ok = club
      ? await save(r.log.editClub(draft.name), () => [changeOf('clubs', club.id, record)])
      : await save(r.log.addClub(draft.name), () => [{ tab: 'clubs', id: '', version: '', record }]);
    if (ok) onDone();
  }
  return (
    <form class="panel stack" onSubmit={submit}>
      <h3>{club ? r.editClub : r.newClub}</h3>
      <div class="fields">
        {input('name', r.clubName, 'text', { required: true, minLength: 2, autofocus: true })}
        {input('contact', r.contact)}
        {input('phone', r.phone, 'tel')}
        {input('email', r.email, 'email')}
        {input('notes', r.notes)}
      </div>
      <Buttons onCancel={onDone} />
    </form>
  );
}

function PersonForm({ person, clubId, onDone }: { person?: Versioned<Competitor>; clubId: string; onDone(): void }) {
  const r = adminTexts().reg;
  const { config, weights, clubs } = state.value!;
  const [draft, setDraft] = useState({
    name: person?.name ?? '', surname: person?.surname ?? '', sex: person?.sex ?? 'M', birthDate: person?.birthDate ?? '', weightId: person?.weightId ?? '',
    belt: person?.belt ?? '', level: person?.level ?? 'A', licence: person?.licence ?? '', noMedals: person?.noMedals ?? false, clubId,
  });
  const set = (more: Partial<typeof draft>) => setDraft({ ...draft, ...more });
  const age = draft.birthDate ? ageOf(draft.birthDate, config) : null;
  const choices = weights.filter((weight) => weight.id === draft.weightId || (weight.sex === draft.sex && (!age || weight.age === age)))
    .sort((a, b) => AGES.indexOf(a.age) - AGES.indexOf(b.age));

  async function submit(event: Event) {
    event.preventDefault();
    const record = {
      id: '', absent: false, leagueId: '', createdAt: '', levelChecked: false, ...person, ...draft,
      ...(person && person.level !== draft.level ? { levelChecked: false } : {}),
    } as Competitor;
    const name = fullName(record);
    const ok = person
      ? await save(r.log.editPerson(name), () => [changeOf('competitors', person.id, record)])
      : await save(r.log.addPerson(name, clubs.find((club) => club.id === draft.clubId)?.name ?? ''), () => [{ tab: 'competitors', id: '', version: '', record }]);
    if (ok) onDone();
  }
  return (
    <form class="panel stack" onSubmit={submit}>
      <h3>{person ? fullName(person) : r.newPerson}</h3>
      <div class="fields">
        <Field label={r.name}><input required autofocus value={draft.name} onInput={(event) => set({ name: event.currentTarget.value })} /></Field>
        <Field label={r.surname}><input required value={draft.surname} onInput={(event) => set({ surname: event.currentTarget.value })} /></Field>
        <Field label={r.sex}><select value={draft.sex} onChange={(event) => set({ sex: event.currentTarget.value as Competitor['sex'], weightId: '' })}>
          {SEXES.map((sex) => <option key={sex} value={sex}>{sex === 'M' ? r.male : r.female}</option>)}
        </select></Field>
        {/* After the private data is deleted, a person has no birth date. */}
        <Field label={r.birth}><input type="date" required={!person || person.birthDate !== ''} value={draft.birthDate} onInput={(event) => set({ birthDate: event.currentTarget.value })} /></Field>
        <Field label={r.weight}><select required value={draft.weightId} onChange={(event) => set({ weightId: event.currentTarget.value })}>
          <option value="">{r.chooseWeight}</option>
          {choices.map((weight) => <option key={weight.id} value={weight.id}>{weightName(weight.id)}{weight.open ? '' : ` (${r.closed})`}</option>)}
        </select></Field>
        <Field label={r.level}><select value={draft.level} onChange={(event) => set({ level: event.currentTarget.value as Competitor['level'] })}>
          {LEVELS.map((level) => <option key={level}>{level}</option>)}
        </select></Field>
        <Field label={r.belt}><select value={draft.belt} onChange={(event) => set({ belt: event.currentTarget.value as Competitor['belt'] })}>
          <option value="">{r.none}</option>
          {BELTS.map((belt) => <option key={belt}>{belt}</option>)}
        </select></Field>
        <Field label={r.licence}><input value={draft.licence} onInput={(event) => set({ licence: event.currentTarget.value })} /></Field>
        <Field label={r.club}><select value={draft.clubId} onChange={(event) => set({ clubId: event.currentTarget.value })}>
          {clubs.map((club) => <option key={club.id} value={club.id}>{club.name}</option>)}
        </select></Field>
      </div>
      {draft.level === 'B' && <label class="check"><input type="checkbox" checked={draft.noMedals} onChange={(event) => set({ noMedals: event.currentTarget.checked })} />{r.noMedals}</label>}
      <Buttons onCancel={onDone} />
    </form>
  );
}

type Panel = '' | 'edit' | 'amount' | 'join' | 'add' | `person:${string}`;

function ClubCard({ club, open, toggle }: { club: Versioned<Club>; open: boolean; toggle(): void }) {
  const r = adminTexts().reg;
  const { competitors, clubs, config } = state.value!;
  const [panel, setPanel] = useState<Panel>('');
  const [amount, setAmount] = useState('');
  const [into, setInto] = useState('');
  const people = competitors.filter((person) => person.clubId === club.id);
  const { due, left } = clubMoney(state.value!, club);
  const link = whatsappLink(club.phone, r.message(club.contact, club.name, people.length, left ? euros(left) : '', config.account, config.holder));
  const pay = (paid: number) => save(r.log.paid(club.name, euros(paid)), () => [changeOf('clubs', club.id, { ...club, paid })]);
  const close = () => setPanel('');

  async function remove() {
    const yes = await confirm({ title: r.delClubTitle, text: r.delClubText(club.name, people.map(fullName), club.paid ? euros(club.paid) : ''), action: r.delClub, danger: true });
    if (yes) await save(r.log.delClub(club.name), () => [...people.map((person) => changeOf('competitors', person.id, null)), changeOf('clubs', club.id, null)]);
  }
  async function join(event: Event) {
    event.preventDefault();
    const kept = clubs.find((item) => item.id === into);
    if (!kept) return;
    const yes = await confirm({ title: r.joinTitle, text: r.joinText(club.name, kept.name, people.length, euros(kept.paid + club.paid)), action: r.joinDo, danger: true });
    if (yes) await save(r.log.join(club.name, kept.name), () => joinClubs(state.value!, kept.id, club.id));
  }
  async function removePerson(person: Competitor) {
    const yes = await confirm({ title: r.delPersonTitle, text: r.delPersonText(fullName(person), club.name), action: r.del, danger: true });
    if (yes) await save(r.log.delPerson(fullName(person)), () => [changeOf('competitors', person.id, null)]);
  }

  return (
    <li class="panel admin-club">
      <button type="button" class="admin-club__head" aria-expanded={open} onClick={() => { close(); toggle(); }}>
        <span class="admin-club__name">{club.name}</span>
        <span class="muted">{people.length ? r.people(people.length) : r.noPeople}</span>
        {left > 0 ? <span class="tag tag--warn">{r.owes(euros(left))}</span> : club.paid > due ? <span class="tag">{r.over(euros(club.paid - due))}</span> : people.length > 0 && <span class="tag tag--ok">{r.paidAll}</span>}
      </button>
      {open && (
        <div class="stack admin-club__body">
          <dl class="admin-facts">
            <div><dt>{r.contact}</dt><dd>{club.contact || r.none}</dd></div>
            <div><dt>{r.phone}</dt><dd>{club.phone ? <a href={`tel:${club.phone}`}>{club.phone}</a> : r.none}</dd></div>
            <div><dt>{r.email}</dt><dd>{club.email || r.none}</dd></div>
            <div><dt>{r.due}</dt><dd class="num">{euros(due)}</dd></div>
            <div><dt>{r.paid}</dt><dd class="num">{euros(club.paid)}</dd></div>
            {club.notes && <div><dt>{r.notes}</dt><dd>{club.notes}</dd></div>}
          </dl>
          <div class="row">
            {left > 0 && <button type="button" class="button" onClick={() => void pay(due)}>{r.markPaid(euros(due))}</button>}
            <button type="button" class="link-button" onClick={() => { setAmount(String(club.paid)); setPanel('amount'); }}>{r.otherAmount}</button>
            {link && <a class="link-button" href={link} target="_blank" rel="noopener noreferrer">{r.whatsapp}</a>}
            <button type="button" class="link-button" onClick={() => setPanel('edit')}>{r.editClub}</button>
            <button type="button" class="link-button" onClick={() => { setInto(''); setPanel('join'); }}>{r.join}</button>
            <button type="button" class="link-button admin-danger" onClick={() => void remove()}>{r.delClub}</button>
          </div>
          {panel === 'edit' && <ClubForm club={club} onDone={close} />}
          {panel === 'amount' && (
            <form class="panel stack" onSubmit={async (event) => { event.preventDefault(); if (await pay(Number(amount))) close(); }}>
              <Field label={r.amount}><input type="number" min="0" max="100000" step="0.01" required autofocus value={amount} onInput={(event) => setAmount(event.currentTarget.value)} /></Field>
              <Buttons onCancel={close} />
            </form>
          )}
          {panel === 'join' && (
            <form class="panel stack" onSubmit={join}>
              <Field label={r.joinInto}><select required value={into} onChange={(event) => setInto(event.currentTarget.value)}>
                <option value="">{r.joinPick}</option>
                {clubs.filter((item) => item.id !== club.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></Field>
              <Buttons onCancel={close} action={r.joinDo} />
            </form>
          )}
          <ul class="admin-people">
            {people.map((person) => (
              <li key={person.id}>
                {panel === `person:${person.id}` ? <PersonForm person={person} clubId={club.id} onDone={close} /> : (
                  <div class="row row--apart">
                    <span><strong>{fullName(person)}</strong> <span class="muted">{weightName(person.weightId)} {person.level}</span></span>
                    <span class="row">
                      <button type="button" class="link-button" aria-label={`${r.edit} ${fullName(person)}`} onClick={() => setPanel(`person:${person.id}`)}>{r.edit}</button>
                      <button type="button" class="link-button admin-danger" aria-label={`${r.del} ${fullName(person)}`} onClick={() => void removePerson(person)}>{r.del}</button>
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {panel === 'add'
            ? <PersonForm clubId={club.id} onDone={close} />
            : <div><button type="button" class="button button--second" onClick={() => setPanel('add')}><Icon name="plus" />{r.addPerson}</button></div>}
        </div>
      )}
    </li>
  );
}

function exportCsv() {
  const r = adminTexts().reg;
  const w = words();
  const { clubs, competitors, weights } = state.value!;
  const rows = clubs.flatMap((club) => {
    const own = competitors.filter((person) => person.clubId === club.id);
    const start = [club.name, club.contact, club.phone, club.email];
    if (own.length === 0) return [[...start, '', '', '', '', '', '', '', '', '', club.paid]];
    return own.map((person, i) => {
      const weight = weights.find((item) => item.id === person.weightId);
      // The money of a club only once, so that the column adds up.
      return [...start, person.name, person.surname, person.sex === 'M' ? r.male : r.female, person.birthDate, weight ? w.ages[weight.age] : '', weight?.label ?? person.weightId, person.level, person.belt, person.licence, i === 0 ? club.paid : ''];
    });
  });
  const url = URL.createObjectURL(new Blob([toCsv([r.csv, ...rows])], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'liga-under-inscripciones.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Registrations() {
  const t = adminTexts();
  const r = t.reg;
  const { clubs, competitors, config } = state.value!;
  const asked = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const [query, setQuery] = useState(asked.get('q') ?? '');
  const [unpaid, setUnpaid] = useState(asked.has('pendientes'));
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const shown = clubs
    .filter((club) => (!unpaid || clubMoney(state.value!, club).left > 0)
      && (!query || matches(query, club.name, club.contact, club.phone) || competitors.some((person) => person.clubId === club.id && matches(query, person.name, person.surname))))
    .sort((a, b) => a.name.localeCompare(b.name));
  // A search that leaves one club shows what was found.
  const current = open ?? (query && shown.length === 1 ? shown[0]!.id : '');

  async function toggle() {
    const opening = !config.registrationOpen;
    const yes = await confirm(opening ? { title: r.openTitle, text: r.openText, action: r.openIt } : { title: r.closeTitle, text: r.closeText, action: r.closeIt });
    if (yes) await run({ busy: t.saving, done: opening ? r.isOpen : r.isClosed, explain }, () => ask('admin.registration', { open: opening }));
  }
  return (
    <>
      <h1>{r.title}</h1>
      <div class={`note row row--apart${config.registrationOpen ? ' note--ok' : ''}`}>
        <strong>{config.registrationOpen ? r.isOpen : r.isClosed}</strong>
        <button type="button" class="button button--second" onClick={() => void toggle()}>{config.registrationOpen ? r.closeIt : r.openIt}</button>
      </div>
      <div class="stack stack--tight">
        <Field label={r.search}><input type="search" value={query} onInput={(event) => { setQuery(event.currentTarget.value); setOpen(null); }} /></Field>
        <div class="row row--apart">
          <label class="check"><input type="checkbox" checked={unpaid} onChange={(event) => setUnpaid(event.currentTarget.checked)} />{r.onlyUnpaid}</label>
          <div class="row">
            <button type="button" class="link-button" onClick={exportCsv} disabled={clubs.length === 0}>{r.export}</button>
            <button type="button" class="button" onClick={() => setAdding(true)}><Icon name="plus" />{r.addClub}</button>
          </div>
        </div>
      </div>
      {adding && <ClubForm onDone={() => setAdding(false)} />}
      {clubs.length === 0 ? <p class="empty"><strong>{r.noClubs}</strong>{r.noClubsText}</p> : shown.length === 0 ? <p class="muted">{r.noMatch}</p> : (
        <ul class="stack stack--tight">
          {shown.map((club) => <ClubCard key={club.id} club={club} open={current === club.id} toggle={() => setOpen(current === club.id ? '' : club.id)} />)}
        </ul>
      )}
    </>
  );
}
