/** Ported from ilay-fisher-portfolio src/lib/gsap.ts, one change: useGSAP is registered too. */
import { useGSAP } from '@gsap/react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

// useGSAP is registered so its contexts come from this same GSAP instance and revert on unmount.
gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText);
ScrollTrigger.config({ ignoreMobileResize: true });

/**
 * The one place GSAP is imported from. Plugins are registered exactly once here,
 * so feature code imports `gsap`, `ScrollTrigger` and `SplitText` from this module.
 */
export { gsap, ScrollTrigger, SplitText };
