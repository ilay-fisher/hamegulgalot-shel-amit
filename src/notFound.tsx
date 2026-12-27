/** Entry point of 404.html: the same shell, fonts and styles as the home page around one section. */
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
import { Shell } from './components/Shell/Shell';
import { createLogger } from './lib/logger';
import { SmoothScroll } from './lib/smoothScroll';
import { NotFound } from './sections/NotFound/NotFound';

const log = createLogger('not-found');
const root = document.getElementById('root');
if (!root) {
  log.error('missing #root element');
  throw new Error('Missing #root element');
}
const home = import.meta.env.BASE_URL;
createRoot(root).render(
  <StrictMode>
    <SmoothScroll>
      <Shell home={home}>
        <NotFound home={home} />
      </Shell>
    </SmoothScroll>
  </StrictMode>,
);
// No path in the log: it is whatever the visitor typed.
log.warn('page not found');
