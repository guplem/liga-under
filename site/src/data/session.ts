import { SHEET_URL } from '../env.ts';
import { createLive } from './live.ts';
import { sheetReader } from './publicSheet.ts';

const storage = (() => { try { return window.localStorage; } catch { return undefined; } })();
/** The public data of this page. It rests while the page is hidden. */
export const live = createLive(sheetReader(SHEET_URL), { storage });
export function startLive(): void {
  const follow = () => (document.hidden ? live.stop() : live.start());
  document.addEventListener('visibilitychange', follow);
  addEventListener('online', follow);
  follow();
}
