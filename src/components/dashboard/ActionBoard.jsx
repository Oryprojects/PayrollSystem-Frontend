import React from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './DashboardComponents.module.css';
import { TODO_TASKS, COST_DATA } from '../../data/mockData';

const ActionBoard = () => {
    const navigate = useNavigate();
    const maxCost = Math.max(...COST_DATA.map(d => d.cost)) * 1.2;

    return (
        <div className={styles.actionBoardGrid}>
            {/* Payroll Cost Summary (Chart) */}
            <div className={styles.card}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <h4 className={styles.cardTitle}>Payroll Cost Summary <br /><small style={{ color: 'var(--color-ink-muted)', fontWeight: 'normal' }}>Monthly payroll breakdown</small></h4>
                    <button style={{ background: 'none', border: '1px solid var(--color-hairline)', padding: '4px 8px', borderRadius: '4px', fontSize: '0.75rem' }}>View More</button>
                </div>

                <div className={styles.chartContainer}>
                    {/* SVG Area Chart Implementation */}
                    <svg width="100%" height="100%" viewBox="0 0 400 150" style={{ overflow: 'visible' }}>
                        <defs>
                            <linearGradient id="chartGradient" x1="0" x2="0" y1="0" y2="1">
                                <stop offset="0%" stopColor="var(--color-brand-amber-deep)" stopOpacity="0.2" />
                                <stop offset="100%" stopColor="var(--color-brand-amber-deep)" stopOpacity="0" />
                            </linearGradient>
                        </defs>

                        {/* Grid Lines */}
                        <line x1="0" y1="0" x2="400" y2="0" stroke="var(--color-hairline)" strokeDasharray="4" />
                        <line x1="0" y1="75" x2="400" y2="75" stroke="var(--color-hairline)" strokeDasharray="4" />
                        <line x1="0" y1="150" x2="400" y2="150" stroke="var(--color-hairline)" strokeDasharray="4" />

                        {/* Area Path */}
                        <path
                            d={`
                                M 0 150
                                ${COST_DATA.map((d, i) => {
                                const x = (i / (COST_DATA.length - 1)) * 400;
                                const y = 150 - (d.cost / maxCost) * 150;
                                return `L ${x} ${y}`;
                            }).join(' ')}
                                L 400 150 Z
                            `}
                            fill="url(#chartGradient)"
                        />

                        {/* Line Path */}
                        <path
                            d={`
                                M 0 ${150 - (COST_DATA[0].cost / maxCost) * 150}
                                ${COST_DATA.map((d, i) => {
                                const x = (i / (COST_DATA.length - 1)) * 400;
                                const y = 150 - (d.cost / maxCost) * 150;
                                return `L ${x} ${y}`;
                            }).join(' ')}
                            `}
                            fill="none"
                            stroke="var(--color-brand-amber-deep)"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />

                        {/* Data Points */}
                        {COST_DATA.map((d, i) => {
                            const x = (i / (COST_DATA.length - 1)) * 400;
                            const y = 150 - (d.cost / maxCost) * 150;
                            return (
                                <g key={d.month}>
                                    <circle cx={x} cy={y} r="4" fill="white" stroke="var(--color-brand-amber-deep)" strokeWidth="2" />
                                    <text x={x} y={170} textAnchor="middle" fontSize="12" fill="var(--color-ink-muted)">{d.month}</text>
                                    <text x={x} y={y - 10} textAnchor="middle" fontSize="10" fontWeight="bold" fill="var(--color-ink)">₹{(d.cost / 1000).toFixed(0)}k</text>
                                </g>
                            );
                        })}
                    </svg>
                </div>
            </div>

            {/* To-Do Tasks */}
            <div className={styles.card}>
                <h4 className={styles.cardTitle}>To-Do Tasks</h4>
                {TODO_TASKS.map(task => (
                    <div key={task.id} className={`${styles.taskItem} ${task.overdue ? styles.taskOverdue : styles.taskPending}`}>
                        <div className={styles.taskHeader}>
                            <span>{task.label}</span>
                            {task.overdue && <span className="material-icons" style={{ fontSize: '14px', color: 'var(--color-danger)' }}>error_outline</span>}
                        </div>
                        <div className={styles.taskStatus}>{task.status}</div>
                    </div>
                ))}

                <div style={{ marginTop: 'auto', paddingTop: '20px' }}>
                    <button
                        style={{ width: '100%', padding: '12px', background: 'var(--color-brand-amber-deep)', color: 'white', borderRadius: '6px', fontWeight: '500', cursor: 'pointer' }}
                        onClick={() => navigate('/employee')}
                    >
                        Employee Self-Service Portal
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ActionBoard;
