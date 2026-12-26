/** The 404 page's one section (R9): the copy of COPY.md "404", a way home and the WhatsApp action. */
import { WhatsAppCta } from '../../components/WhatsAppCta/WhatsAppCta';
import { copy } from '../../content/copy';
import './NotFound.css';

/** `home` is the home page's URL under the build's base path. */
export function NotFound({ home }: { home: string }) {
  return (
    <section className="section" id="not-found">
      <div className="wrap not-found">
        <h1>{copy.notFound.title}</h1>
        <WhatsAppCta placement="not-found" label={copy.hero.cta} />
        <a className="link" href={home}>
          <span className="link__text">{copy.notFound.home}</span>
          <span className="link__arrow" aria-hidden="true">
            ←
          </span>
        </a>
      </div>
    </section>
  );
}
