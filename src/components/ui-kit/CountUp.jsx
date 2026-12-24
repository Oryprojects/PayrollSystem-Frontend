import React, { useEffect, useRef, useState } from 'react';

// Animated number that eases from 0 to `value` on mount. Honors reduced-motion.
// `decimals` (default 0) is how many decimals survive the rounding, so money with paise is not cut to rupees.
// `format` maps the rounded number to a display string (e.g. "₹" + n.toLocaleString()).
export default function CountUp({ value, duration = 900, decimals = 0, format = (n) => n, className, style }) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(target);
  const raf = useRef(null);

  useEffect(() => {
    const reduce = typeof window !== 'undefined'
      && window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setDisplay(target); return undefined; }

    let start = null;
    const from = 0;
    const tick = (t) => {
      if (start == null) start = t;
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(from + (target - from) * eased);
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [target, duration]);

  return <span className={className} style={style}>{format(Math.round(display * 10 ** decimals) / 10 ** decimals)}</span>;
}
