// A script made of memory with invented people, only for the captures of the registration.
import type { Envelope, Payment } from '../../../shared/api.ts';
import type { EventState } from '../../../shared/model.ts';

export function fakeScript(scene: EventState): (body: string) => string {
  const payment: Payment = { clubName: 'Dojang Ejemplo', competitors: 13, total: 260, added: 10, addedAmount: 200, price: 20, account: 'ES00 0000 0000 0000 0000 0000', holder: 'Persona Inventada', concept: 'Dojang Ejemplo' };
  return (body) => {
    const { action } = JSON.parse(body) as Envelope;
    const data = action === 'club.info'
      ? { open: true, price: 20, closes: scene.config.registrationCloses, config: scene.config, weights: scene.weights, clubs: scene.clubs.map((club) => ({ id: club.id, name: club.name, hint: club.phone.slice(-3) })) }
      : { token: 'fake', name: 'Dojang Ejemplo', competitors: [], payment };
    return JSON.stringify({ ok: true, data });
  };
}
