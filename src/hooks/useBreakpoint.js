import { useState, useEffect } from 'react';

/**
 * Breakpoint thresholds (px) shared by the JS hooks and the CSS foundation
 * (see the `.rp-*` utilities in index.css — keep these in sync).
 *   mobile  : phone            (< 640)
 *   laptop  : small laptop up  (>= 1024)
 *   desktop : large desktop up (>= 1280)
 */
export const BP = {
  mobile: 640,
  laptop: 1024,
  desktop: 1280,
};

/**
 * SSR-safe media-query hook. Returns whether `query` currently matches.
 * Guards `window`/`matchMedia` (returns false during SSR / non-browser),
 * and supports Safari < 14 (addListener/removeListener) alongside modern
 * addEventListener.
 */
export function useMediaQuery(query) {
  const getMatch = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false;

  const [matches, setMatches] = useState(getMatch);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);

    onChange(); // sync immediately in case the query changed between renders

    if (mql.addEventListener) mql.addEventListener('change', onChange);
    else mql.addListener(onChange); // Safari < 14

    return () => {
      if (mql.removeEventListener) mql.removeEventListener('change', onChange);
      else mql.removeListener(onChange);
    };
  }, [query]);

  return matches;
}

/**
 * Semantic breakpoint flags for conditional rendering / inline styles.
 *   isMobile   : < 640
 *   isTablet   : 640 – 1023
 *   isLaptopUp : >= 1024
 *   isDesktop  : >= 1280
 * SSR-safe (all false until mounted in a browser).
 */
export function useBreakpoint() {
  const isMobile = useMediaQuery(`(max-width: ${BP.mobile - 1}px)`);
  const isTablet = useMediaQuery(
    `(min-width: ${BP.mobile}px) and (max-width: ${BP.laptop - 1}px)`
  );
  const isLaptopUp = useMediaQuery(`(min-width: ${BP.laptop}px)`);
  const isDesktop = useMediaQuery(`(min-width: ${BP.desktop}px)`);

  return { isMobile, isTablet, isLaptopUp, isDesktop };
}

export default useBreakpoint;
