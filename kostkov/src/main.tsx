import { render } from 'preact';
import '@fontsource-variable/rubik/wght.css';
import '@fontsource/andika/latin-400.css';
import '@fontsource/andika/latin-ext-400.css';
import '@fontsource/andika/latin-700.css';
import '@fontsource/andika/latin-ext-700.css';
import './style/tokens.css';
import './style/app.css';
import { App } from './App';
import { wake } from './audio/sound';
import { unlockVoice } from './audio/speech';

addEventListener('click', unlockVoice, { once: true, capture: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

render(<App />, document.getElementById('app')!);
