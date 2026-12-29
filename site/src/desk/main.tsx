import '../styles/base.css';
import '../styles/desk.css';
import { render } from 'preact';
import { startLanguage } from '../ui/i18n.ts';
import { App } from './App.tsx';

startLanguage(['es', 'ca']);
render(<App />, document.getElementById('app')!);
