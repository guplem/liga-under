import '../styles/base.css';
import '../styles/desk.css';
import { render } from 'preact';
import { startLanguage } from '../ui/i18n.ts';
import { App } from './App.tsx';

startLanguage(['es', 'ca']);
history.scrollRestoration = 'manual'; // The list goes to the current bout by itself.
render(<App />, document.getElementById('app')!);
// Only helps to open the page without internet. Without it, everything else works the same.
if (import.meta.env.PROD) navigator.serviceWorker?.register('./sw.js', { updateViaCache: 'none' }).catch(() => undefined);
