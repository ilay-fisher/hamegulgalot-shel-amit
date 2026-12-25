/** How a roll is made (R7 §2). Foundation stub: WS2 adds the video and the scroll moment. */
import { Reveal } from '../../components/Reveal/Reveal';
import { copy } from '../../content/copy';
import './Process.css';

/** The `#process` section. */
export function Process() {
  return (
    <section className="section" id="process" tabIndex={-1}>
      <div className="wrap">
        <Reveal as="h2" className="section-title">
          {copy.process.title}
        </Reveal>
        <ol className="steps">
          {copy.process.steps.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
