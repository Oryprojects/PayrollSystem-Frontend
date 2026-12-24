import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { wrapDeptName } from './deptChartLabels';

const LINE_PX = 13;
// Room under the bars for up to three wrapped name lines, the employee count and a little air.
const AXIS_HEIGHT = 74;

// One department's label: its name (wrapped to the slot it has) and, under it, how many employees the bars cover.
function DeptTick({ x, y, payload, width, visibleTicksCount, rows, colors }) {
  const row = rows.find(d => d.name === payload.value);
  const n = row?.employeeCount ?? 0;
  const countText = `${n} ${n === 1 ? 'employee' : 'employees'}`;
  const slot = (width || 600) / Math.max(visibleTicksCount || rows.length || 1, 1);
  const maxChars = Math.max(6, Math.min(20, Math.floor(slot / 6.4)));
  const lines = wrapDeptName(payload.value, maxChars);
  return (
    <g transform={`translate(${x},${y})`}>
      <title>{`${payload.value} · ${countText}`}</title>
      {lines.map((line, i) => (
        <text key={i} x={0} y={0} dy={12 + i * LINE_PX} textAnchor="middle" fontSize={12} fill={colors.faint}>{line}</text>
      ))}
      <text x={0} y={0} dy={12 + lines.length * LINE_PX + 2} textAnchor="middle" fontSize={11} fontWeight={600} fill={colors.mid}>
        {countText}
      </text>
    </g>
  );
}

// Three series: raw Present / Paid Leave / Absent (LOP) day-counts per department. Paid Leave was added 2026-09-01 —
// Present+LOP alone silently fell short of each department's own working-days total with nothing explaining the gap.
// A raw-count chart makes a bigger department's bars naturally taller than a 1-person department's at identical
// attendance quality, so the employee count under each name and the rate in the tooltip keep that context visible
// next to the bars. `width` is for tests (a fixed-size chart); in the page the chart fills its card.
export default function DeptAttendanceChart({ data, colors, width, height = 300 }) {
  const chart = (
    <BarChart data={data} width={width} height={width ? height : undefined} barGap={6} margin={{ top: 20, bottom: 8 }}>
      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={colors.line} />
      {/* interval=0: render EVERY department; the default "preserveEnd" drops ticks it thinks overlap and was silently
          hiding the first department (BuG-004). The tick wraps long names instead of letting them collide. */}
      <XAxis
        dataKey="name" axisLine={false} tickLine={false} interval={0} height={AXIS_HEIGHT}
        tick={<DeptTick rows={data} colors={colors} />}
      />
      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: colors.faint }} allowDecimals={false} />
      <RTooltip
        cursor={{ fill: 'rgba(108,92,231,0.06)' }}
        contentStyle={{ borderRadius: 10, border: `1px solid ${colors.border}`, fontSize: 12 }}
        formatter={(value, name, props) => {
          const p = props.payload;
          const n = p.employeeCount ?? 0;
          return [
            `${value} days (${p.attendanceRate}% attendance rate of ${p.workingDays} working-days · ${n} ${n === 1 ? 'employee' : 'employees'})`,
            name,
          ];
        }}
      />
      <Legend verticalAlign="top" align="right" height={28} iconType="circle" wrapperStyle={{ fontSize: 12 }} />
      <Bar dataKey="Present" name="Present" fill={colors.blue} radius={[5, 5, 0, 0]} barSize={28} />
      <Bar dataKey="PaidLeave" name="Absent" fill={colors.amber} radius={[5, 5, 0, 0]} barSize={28} />
      <Bar dataKey="Absent" name="LOP" fill={colors.red} radius={[5, 5, 0, 0]} barSize={28} />
    </BarChart>
  );
  return width ? chart : <ResponsiveContainer width="100%" height={height}>{chart}</ResponsiveContainer>;
}
