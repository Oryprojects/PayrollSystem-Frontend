import { useState, useRef, useCallback, useLayoutEffect, useEffect } from 'react';
import tabStyles from '../PayslipDesignTab.module.css';
import PayslipTemplate from '../../../../../components/payroll/PayslipTemplate';

/** Live A4 payslip preview, scaled to fit its container width. */
export default function ScaledPreview({ data, company }) {
  const outerRef = useRef();
  const innerRef = useRef();
  const [scale, setScale] = useState(0.5);
  const [wrapH, setWrapH] = useState(600);
  const [leftPad, setLeftPad] = useState(0);

  const measure = useCallback(() => {
    if (!outerRef.current || !innerRef.current) return;
    const outerW = outerRef.current.clientWidth;
    const w = outerW - 24;
    const s = Math.min(1, Math.max(0.28, w / 794));
    setScale(s);
    setWrapH(Math.round(innerRef.current.offsetHeight * s));
    // Center the scaled paper: with transform-origin top-left it otherwise hugs
    // the left edge and dumps all the spare width on the right.
    setLeftPad(Math.max(0, Math.round((outerW - 794 * s) / 2)));
  }, []);

  // Wire up ResizeObserver for container width changes
  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (outerRef.current) ro.observe(outerRef.current);
    return () => ro.disconnect();
  }, [measure]);

  // Re-measure when data changes (row count affects payslip height)
  useEffect(() => {
    const t = setTimeout(measure, 80);
    return () => clearTimeout(t);
  }, [data, measure]);

  return (
    <div ref={outerRef} className={tabStyles.previewScaleOuter}>
      <div style={{ height: wrapH, overflow: 'hidden', position: 'relative' }}>
        <div
          ref={innerRef}
          style={{ width: 794, transform: `scale(${scale})`, transformOrigin: 'top left', position: 'absolute', left: leftPad }}
        >
          <PayslipTemplate data={data} company={company} />
        </div>
      </div>
    </div>
  );
}
