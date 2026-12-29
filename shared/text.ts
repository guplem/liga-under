// Comparing what people type: names, clubs and phones.

/** Lower case, no accents (ç, ñ and l·l too), single spaces, no punctuation. */
export function plain(text: string): string {
  return text.normalize('NFKD').toLowerCase()
    .replace(/[\p{M}·]/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Every word of the query is inside the fields. */
export function matches(query: string, ...fields: string[]): boolean {
  const all = plain(fields.join(' '));
  return plain(query).split(' ').every((word) => all.includes(word));
}

const COMMON = new Set(('club taekwondo tkd taekwon do gimnas gimnasio gym escuela escola esportiu deportivo associacio asociacion '
  + 'ce cd c d e el la els les l lo los las un una de del dels').split(' '));

/** What is left of a club name without the words that many clubs have. */
export function clubKey(name: string): string {
  const all = plain(name);
  return all.split(' ').filter((word) => !COMMON.has(word)).join(' ') || all;
}

/** Typing mistakes between two texts: a letter added, missing, changed, or two swapped. */
function mistakes(a: string, b: string): number {
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      let best = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, before[j - 2]! + 1);
      row.push(best);
    }
    [before, last] = [last, row];
  }
  return last[b.length]!;
}

/** How far two club keys are: 0 is the same, null is another club. */
function distance(a: string, b: string): number | null {
  if (a === b) return 0;
  if (` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `)) return 1;
  if (Math.min(a.length, b.length) < 5) return null;
  const count = mistakes(a, b);
  return count <= 2 ? 1 + count : null;
}

/** The clubs that may be the one with this name, best first. */
export function similarClubs<T extends { name: string }>(name: string, clubs: readonly T[]): T[] {
  const key = clubKey(name);
  if (!key) return [];
  return clubs
    .flatMap((club) => {
      const other = clubKey(club.name);
      const far = other ? distance(key, other) : null;
      return far === null ? [] : [{ club, far }];
    })
    .sort((a, b) => a.far - b.far)
    .map((found) => found.club);
}

/** Only the digits, without the Spanish prefix. */
export function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, '').replace(/^(?:0034|34)(?=\d{9}$)/, '');
}

export function samePhone(a: string, b: string): boolean {
  const digits = phoneDigits(a);
  return digits !== '' && digits === phoneDigits(b);
}

/** A link that opens WhatsApp with the message written, or '' when there is no usable phone. */
export function whatsappLink(phone: string, message: string): string {
  const digits = phoneDigits(phone).replace(/^00/, '');
  if (digits.length < 9) return '';
  return `https://wa.me/${digits.length === 9 ? '34' : ''}${digits}?text=${encodeURIComponent(message)}`;
}
