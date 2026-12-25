/**
 * Fixed bottom bar with the CTA, shown at 768px and under on every scroll position (R4).
 * `data-bar="always"` opts out of the kit's hide-until-scrolled behaviour. An `aside` puts it in a landmark
 * without needing new label text.
 */
import { copy } from '../../content/copy';
import { WhatsAppCta } from '../WhatsAppCta/WhatsAppCta';

/** The mobile action bar. */
export function ActionBar() {
  return (
    <aside className="actionbar" data-bar="always">
      <WhatsAppCta placement="action-bar" label={copy.whatsapp.actionBar} />
    </aside>
  );
}
