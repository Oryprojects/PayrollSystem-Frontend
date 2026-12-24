import React from 'react';
import { NavLink } from 'react-router-dom';
import { formatDate } from '../../../utils/dateTime';

export default function PrePayrollChecklist({
    selectedMonthName,
    selectedYear,
    attendanceStatus,
    runStatus,
    employeeCount,
    payPeriodInfo,
    loading
}) {
    // Determine checklist states
    const hasEmployees = employeeCount > 0;
    const attendanceApproved = attendanceStatus === 'APPROVED' || attendanceStatus === 'LOCKED';
    const notProcessed = runStatus !== 'PROCESSED';

    const getStatusColor = (status, expected) => {
        if (loading) return 'var(--color-ink-muted)'; // gray
        if (status === expected || (status === 'LOCKED' && expected === 'APPROVED')) return 'var(--color-success)'; // green
        return 'var(--color-danger)'; // red
    };

    const getStatusIcon = (status, expected) => {
        if (loading) return 'hourglass_empty';
        if (status === expected || (status === 'LOCKED' && expected === 'APPROVED')) return 'check_circle';
        return 'cancel';
    };

    return (
        <div style={{
            background: 'var(--color-surface)',
            borderRadius: '12px',
            border: '1px solid var(--color-hairline)',
            padding: '24px',
            marginBottom: '24px'
        }}>
            <h3 style={{
                margin: '0 0 16px',
                fontSize: '1.1rem',
                fontWeight: 700,
                color: 'var(--color-ink)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
            }}>
                <span className="material-icons" style={{ color: 'var(--color-primary-hover)' }}>fact_check</span>
                Pre-Payroll Checklist ({selectedMonthName} {selectedYear})
            </h3>
            
            <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
                <ChecklistItem
                    icon={getStatusIcon(hasEmployees, true)}
                    color={getStatusColor(hasEmployees, true)}
                    title="Active Employees Found"
                    text={hasEmployees ? `${employeeCount} employees` : 'No active employees'}
                />
                
                <ChecklistItem
                    icon={getStatusIcon(attendanceApproved, true)}
                    color={getStatusColor(attendanceApproved, true)}
                    title={attendanceApproved ? "Attendance Approved" : "Attendance Pending"}
                    text={(() => {
                        if (attendanceStatus === 'APPROVED') return 'Ready for payroll';
                        if (attendanceStatus === 'LOCKED') return 'Period is locked';
                        if (attendanceStatus === 'NOT_FOUND') return 'HR must sync & approve first';
                        return `Current status: ${attendanceStatus}`;
                    })()}
                    action={!attendanceApproved && (
                        <NavLink to="/hr/attendance" style={{ color: 'var(--color-primary-hover)', textDecoration: 'none', fontWeight: 600, fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                            Go to HR Attendance <span className="material-icons" style={{ fontSize: '1rem' }}>arrow_forward</span>
                        </NavLink>
                    )}
                />

                <ChecklistItem
                    icon={getStatusIcon(notProcessed, true)}
                    color={getStatusColor(notProcessed, true)}
                    title={notProcessed ? "Ready to Process" : "Already Processed"}
                    text={notProcessed ? 'No duplicate run found' : `Processed on ${payPeriodInfo?.processedAt ? formatDate(payPeriodInfo.processedAt) : 'Unknown'}`}
                />
            </div>
            
            {!attendanceApproved && !loading && (
                <div style={{
                    marginTop: '16px',
                    padding: '12px 16px',
                    background: 'var(--color-danger-light)',
                    border: '1px solid var(--color-danger-light)',
                    borderRadius: '8px',
                    color: 'var(--color-danger-text)',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                }}>
                    <span className="material-icons">info</span>
                    The 'Process Payroll' button is disabled because attendance for this period has not been approved.
                </div>
            )}
        </div>
    );
}

function ChecklistItem({ icon, color, title, text, action }) {
    return (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flex: '1 1 200px' }}>
            <span className="material-icons" style={{ color: color, fontSize: '1.5rem', marginTop: '2px' }}>
                {icon}
            </span>
            <div>
                <div style={{ fontWeight: 700, color: 'var(--color-ink)', fontSize: '0.95rem' }}>{title}</div>
                <div style={{ color: 'var(--color-ink-muted)', fontSize: '0.85rem', marginTop: '4px' }}>{text}</div>
                {action}
            </div>
        </div>
    );
}
