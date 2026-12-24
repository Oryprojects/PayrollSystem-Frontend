import React from 'react';

// Faint "Aspiring Intelligence" dot-network motif (the brand's neural signature).
// Deterministic node layout — no randomness, so it renders identically every time.
const NODES = [
  [8, 30], [20, 12], [22, 55], [35, 35], [48, 18], [50, 62],
  [63, 40], [72, 20], [78, 58], [88, 34], [95, 50], [40, 78],
  [60, 80], [15, 75], [85, 78],
];
const LINKS = [
  [0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 6], [5, 6], [6, 7], [6, 8],
  [7, 9], [8, 9], [9, 10], [5, 11], [11, 12], [2, 13], [12, 14], [8, 14],
];

export default function NeuralAccent({
  className = '',
  opacity = 0.1,
  stroke = '#1B6FC2',
  dot = '#F5A623',
  style,
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 100 90"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity, pointerEvents: 'none', ...style }}
    >
      {LINKS.map(([a, b], i) => (
        <line
          key={i}
          x1={NODES[a][0]} y1={NODES[a][1]} x2={NODES[b][0]} y2={NODES[b][1]}
          stroke={stroke} strokeWidth="0.3"
        />
      ))}
      {NODES.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.3 : 0.8} fill={i % 4 === 0 ? dot : stroke} />
      ))}
    </svg>
  );
}
