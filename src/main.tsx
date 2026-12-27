/** Entry point: self-hosted Hebrew fonts, global styles, smooth scroll around the page. */
// Stylesheets first, in cascade order: the kit, fonts, tokens, project rules, then each component's own.
import './styles/kit.css';
import '@fontsource-variable/assistant';
// The display face (D35), only the two subsets the page's characters need.
import '@fontsource/suez-one/hebrew-400.css';
import '@fontsource/suez-one/latin-400.css';
import './styles/tokens.css';
import './styles/global.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createLogger } from './lib/logger';
import { SmoothScroll } from './lib/smoothScroll';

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
