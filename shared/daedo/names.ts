interface Person { name: string; surname: string }

const words = (text: string): string[] =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Daedo writes "SURNAME SURNAME N.", but a full name in any order is also accepted. */
function isPerson(written: string, person: Person): boolean {
  const all = words(written);
  const initials = all.filter((word) => word.length === 1);
  const rest = all.filter((word) => word.length > 1);
  const name = words(person.name);
  const surname = words(person.surname);
  if (!initials.every((initial) => name.some((word) => word.startsWith(initial)))) return false;
  if (!rest.some((word) => surname.includes(word))) return false;
  if (rest.every((word) => name.includes(word) || surname.includes(word))) return true;
  // More words than the registration has, such as a second surname.
  return rest.includes(surname[0]!) && (initials.length > 0 || name.every((word) => rest.includes(word)));
}

/** Compares the names of the file with the ones of the bout, without accents or case, and with "SURNAME N." forms. */
export function compareNames(
  file: { blueName: string; redName: string },
  bout: { blue: Person; red: Person },
): 'match' | 'swapped' | 'different' | 'unknown' {
  const known = [file.blueName, file.redName, bout.blue.surname, bout.red.surname].every((text) => words(text).length > 0);
  if (!known) return 'unknown';
  if (isPerson(file.blueName, bout.blue) && isPerson(file.redName, bout.red)) return 'match';
  if (isPerson(file.blueName, bout.red) && isPerson(file.redName, bout.blue)) return 'swapped';
  return 'different';
}
