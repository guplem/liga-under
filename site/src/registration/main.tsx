import { render } from 'preact';
import '../styles/base.css';
import '../styles/registration.css';
import { startLanguage } from '../ui/i18n.ts';
import { App } from './App.tsx';

startLanguage(['ca', 'es', 'en']);
render(<App />, document.getElementById('app')!);
