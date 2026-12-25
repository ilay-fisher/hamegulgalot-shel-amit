/** Entry point: self-hosted Hebrew fonts, global styles, smooth scroll around the page. */
import '@fontsource-variable/assistant';
import '@fontsource-variable/frank-ruhl-libre';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createLogger } from './lib/logger';
import { SmoothScroll } from './lib/smoothScroll';
import './styles/tokens.css';
import './styles/global.css';

const log = createLogger('app');
const root = document.getElementById('root');
if (!root) {
  log.error('missing #root element');
  throw new Error('Missing #root element');
}
createRoot(root).render(
  <StrictMode>
    <SmoothScroll>
      <App />
    </SmoothScroll>
  </StrictMode>,
);
log.info('mounted');
// Tells the inline failsafe in index.html that the app booted.
(window as Window & { __appReady?: boolean }).__appReady = true;
