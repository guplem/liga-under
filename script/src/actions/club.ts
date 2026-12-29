// What a coach can do: prove a club, and add competitors to it.
import type { OwnCompetitor, Payment, Responses } from '../../../shared/api.ts';
import { ageOf, fullName, type Club, type Competitor } from '../../../shared/model.ts';
import { plain } from '../../../shared/text.ts';
import { attempt, isPhone, openSession } from '../access.ts';
import { isTest } from '../config.ts';
import { Fail, badRequest, notFound, refuse } from '../fail.ts';
import { applyEdits, newIds } from '../people.ts';
import type { Store } from '../store.ts';
import type { Request, Write } from '../write.ts';

export function clubInfo({ store }: Request<'club.info'>): Responses['club.info'] {
  const { registrationOpen, price, registrationCloses, date, year, ages } = store.config();
  return {
    open: registrationOpen, price, closes: registrationCloses, config: { date, year, ages }, weights: store.table('weights').items,
    clubs: store.table('clubs').items.map(({ id, name, phone }) => ({ id, name, hint: phone.replace(/\D/g, '').slice(-3) })),
  };
}

function payment(store: Store, club: Club, added: number): Payment {
  const { price: configured, account, holder } = store.config();
  const price = configured ?? 0;
  const competitors = store.table('competitors').items.filter((person) => person.clubId === club.id).length;
  return { clubName: club.name, competitors, total: competitors * price, added, addedAmount: added * price, price, account, holder, concept: club.name };
}

export function openClub({ data, device, store, properties }: Request<'club.open'>): Responses['club.open'] {
  const club = store.table('clubs').get(data.clubId);
  if (!club) throw notFound('clubId');
  attempt('club', club.id, device, () => isPhone(data.phone, club.phone));
  const label = new Map(store.table('weights').items.map((weight) => [weight.id, weight.label]));
  const competitors = store.table('competitors').items.filter((person) => person.clubId === club.id)
    .map(({ name, surname, weightId, level }): OwnCompetitor => ({ name, surname, weightLabel: label.get(weightId) ?? weightId, level }));
  return { token: openSession('club', club.id, properties).token, name: club.name, competitors, payment: payment(store, club, 0) };
}

const samePerson = (person: Pick<Competitor, 'name' | 'surname' | 'birthDate' | 'clubId'>): string => [plain(fullName(person)), person.birthDate, person.clubId].join('|');

export const register: Write<'club.register'> = {
  run({ data, session, store, properties }, { at }) {
    const config = store.config();
    if (!config.registrationOpen) throw new Fail({ code: 'closed' });
    const { role, clubId } = session();
    const clubs = store.table('clubs');
    if ((role === 'club') !== (data.club === null)) throw badRequest('club'); // A new club, or a session of its own.
    if (data.club && clubs.items.some((club) => plain(club.name) === plain(data.club!.name))) throw refuse('duplicate', [data.club.name]);
    if (!data.club && !clubs.get(clubId)) throw new Fail({ code: 'session' });

    const weights = new Map(store.table('weights').items.map((weight) => [weight.id, weight]));
    const taken = new Set(store.table('competitors').items.map(samePerson));
    for (const person of data.competitors) {
      const weight = weights.get(person.weightId);
      if (!weight?.open || !config.ages[weight.age].open || weight.sex !== person.sex) throw refuse('closed-weight', [fullName(person)]);
      if (ageOf(person.birthDate, config) !== weight.age) throw refuse('wrong-age', [fullName(person)]);
      if (person.level === 'B' && !person.noMedals) throw refuse('needs-declaration', [fullName(person)]);
      const same = samePerson({ ...person, clubId });
      if (taken.has(same)) throw refuse('duplicate', [fullName(person)]);
      taken.add(same);
    }

    const club: Club = clubs.get(clubId) ?? { ...data.club!, id: newIds(store, properties, 'clubs', 1)[0]!, paid: 0, notes: '', test: isTest(), createdAt: at };
    const ids = newIds(store, properties, 'competitors', data.competitors.length);
    const changes = applyEdits(store, {
      clubs: data.club ? [{ id: club.id, item: club }] : [],
      competitors: data.competitors.map((person, i) => ({
        id: ids[i]!, item: { ...person, id: ids[i]!, clubId: club.id, levelChecked: false, leagueId: '', absent: false, createdAt: at } satisfies Competitor,
      })),
    });
    const added = data.competitors.length;
    return { who: `Club ${club.name}`, summary: `${data.club ? 'Club nuevo' : 'Club ya inscrito'}, ${club.name}: ${added} más`, changes, answer: { clubId: club.id, added } };
  },
  reply({ clubId, added }: { clubId: string; added: number }, { store, properties, key }, { at }) {
    const club = store.table('clubs').get(clubId);
    if (!club) throw notFound('clubId');
    return { token: openSession('club', clubId, properties, Date.parse(at), key).token, payment: payment(store, club, added) };
  },
};
