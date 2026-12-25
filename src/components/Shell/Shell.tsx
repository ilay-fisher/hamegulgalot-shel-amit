/** The frame around every section: header, main (skip-link target), footer and action bar. */
import type { ReactNode } from 'react';
import { ActionBar } from '../ActionBar/ActionBar';
import { Footer } from '../Footer/Footer';
import { Nav } from '../Nav/Nav';

/** Page shell. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <Nav />
      <main id="top" tabIndex={-1}>
        {children}
      </main>
      <Footer />
      <ActionBar />
    </>
  );
}
