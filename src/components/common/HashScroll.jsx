import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Scrolls to the element matching the URL's #hash after every navigation, or
 * resets to the top when there's no hash. React Router does neither on its
 * own — without this, navigating to a new route keeps whatever scroll offset
 * you were previously at, so e.g. clicking "Book a Demo" while scrolled deep
 * into the homepage lands you deep into the new page instead of its top.
 */
export default function HashScroll() {
  const { hash, pathname } = useLocation();

  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      return undefined;
    }
    const id = hash.slice(1);

    // Wait a frame so the destination route has actually mounted its DOM
    // before we look up the element to scroll to.
    let raf2;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [hash, pathname]);

  return null;
}
