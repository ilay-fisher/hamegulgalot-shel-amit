/** The one page, in the order of docs/REQUIREMENTS.md R7. Each section owns its folder. */
import { Shell } from './components/Shell/Shell';
import { Boxes } from './sections/Boxes/Boxes';
import { Closing } from './sections/Closing/Closing';
import { Coffee } from './sections/Coffee/Coffee';
import { Hero } from './sections/Hero/Hero';
import { Process } from './sections/Process/Process';
import { Trust } from './sections/Trust/Trust';

/** The whole page. */
export function App() {
  return (
    <Shell>
      <Hero />
      <Process />
      <Trust />
      <Coffee />
      <Boxes />
      <Closing />
    </Shell>
  );
}
