/** Page footer: the one line from the copy on the dark ground (taste "footer-dark"). */
import { copy } from '../../content/copy';

/** The site footer. */
export function Footer() {
  return (
    <footer className="footer footer--dark ground-inverse site-footer">
      <div className="wrap">
        <p className="site-footer__line">
          <span className="mark" data-mark="ring" aria-hidden="true" />
          {copy.footer.line}
        </p>
      </div>
    </footer>
  );
}
