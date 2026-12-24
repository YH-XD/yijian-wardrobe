import { render } from 'preact';
import './style.css';
import { App } from './ui/app';
import { boot } from './logic/store';
render(<App />, document.getElementById('app')!);
boot();
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => { }));
