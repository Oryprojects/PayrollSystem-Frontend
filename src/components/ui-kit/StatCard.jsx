import React from 'react';
import { motion as Motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { C, GRADIENT } from './tokens';

const ACCENTS = { blue: C.blue, amber: C.amber, green: C.green, gradient: GRADIENT };

// Signature KPI card: blue→amber top hairline, mono tabular value, hover lift.
export default function StatCard({ label, value, sub, icon, accent = 'blue', onClick, trend }) {
  const bar = ACCENTS[accent] || C.blue;
  return (
    <Motion.div
      variants={{
        hidden: { opacity: 0, y: 16 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.16, 1, 0.3, 1] } },
      }}
      whileHover={{ y: -4, boxShadow: '0 8px 28px rgba(27,111,194,0.16)' }}
      whileTap={onClick ? { scale: 0.98 } : {}}
      onClick={onClick}
      style={{
        flex: '1 1 175px', minWidth: 170, background: C.white, borderRadius: 16,
        padding: '22px 22px 18px', border: `1px solid ${C.border}`, position: 'relative',
        overflow: 'hidden', cursor: onClick ? 'pointer' : 'default',
        boxShadow: '0 2px 12px rgba(11,27,51,0.05)',
      }}
    >
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: bar }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontFamily: "'JetBrains Mono', ui-monospace, monospace",
            fontSize: '1.7rem', fontWeight: 700, color: C.text, lineHeight: 1.1,
            fontVariantNumeric: 'tabular-nums',
          }}>{value}</div>
          <div style={{ fontSize: '0.79rem', color: C.muted, marginTop: 6, fontWeight: 500 }}>{label}</div>
          {sub && <div style={{ fontSize: '0.71rem', color: C.faint, marginTop: 3 }}>{sub}</div>}
        </div>
        {icon && (
          <div style={{
            width: 44, height: 44, borderRadius: 12, flexShrink: 0, marginLeft: 12,
            background: C.blueL, color: C.blue, display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>{icon}</div>
        )}
      </div>
      {trend && (
        <div style={{ marginTop: 10, fontSize: '0.73rem', fontWeight: 600, color: trend.up ? C.green : C.red }}>
          {trend.label}
        </div>
      )}
      {onClick && (
        <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 4, color: C.blue, fontSize: '0.73rem', fontWeight: 600 }}>
          View details <ArrowUpRight size={11} />
        </div>
      )}
    </Motion.div>
  );
}
