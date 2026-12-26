/** The frame around every section: header, main (skip-link target), footer and action bar. */
import type { ReactNode } from 'react';
import { ActionBar } from '../ActionBar/ActionBar';
import { Footer } from '../Footer/Footer';
import { Nav } from '../Nav/Nav';

/** Page shell. `home` is passed on to the header on pages other than the home page. */
export function Shell({ children, home }: { children: ReactNode; home?: string }) {
  return (
    <>
      <Nav home={home} />
      <main id="top" tabIndex={-1}>
        {children}
      </main>
      <Footer />
      <ActionBar />
    </>
  );
}
