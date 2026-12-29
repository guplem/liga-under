import { signal } from '@preact/signals';

const read = () => location.hash.replace(/^#\/?/, '').split('?')[0]!.split('/').filter(Boolean).map(decodeURIComponent);
/** "#/ligas/CM-33-A" is ['ligas', 'CM-33-A']. */
export const route = signal<string[]>(read());
addEventListener('hashchange', () => {
  route.value = read();
  scrollTo(0, 0);
});
