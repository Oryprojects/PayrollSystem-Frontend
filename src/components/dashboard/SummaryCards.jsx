import React from 'react';
import styles from './DashboardComponents.module.css';
import { DEDUCTION_SUMMARY, EMPLOYEE_SUMMARY, ACTION_ITEMS } from '../../data/mockData';

const SummaryCards = () => {
    const formatCurrency = (amount) => '₹' + amount.toLocaleString('en-IN', { minimumFractionDigits: 2 });

    return (
        <div className={styles.summaryContainer}>
            {/* Deduction Summary */}
            <div className={styles.card}>
                <h4 className={styles.cardTitle}>Deduction Summary</h4>
                <div className={styles.row}>
                    <label>Professional Tax</label>
                    <span>{formatCurrency(DEDUCTION_SUMMARY.professionalTax)}</span>
                </div>
                <div className={styles.row}>
                    <label>PF Employee</label>
                    <span>{formatCurrency(DEDUCTION_SUMMARY.pfEmployee)}</span>
                </div>
                <div className={styles.row}>
                    <label>ESI Employee</label>
                    <span>{formatCurrency(DEDUCTION_SUMMARY.esiEmployee)}</span>
                </div>
                <div className={`${styles.row} ${styles.totalRow}`}>
                    <label>Total Deductions</label>
                    <span>{formatCurrency(DEDUCTION_SUMMARY.totalDeductions)}</span>
                </div>
            </div>

            {/* Employee Summary */}
            <div className={styles.card}>
                <h4 className={styles.cardTitle}>Employee Summary</h4>
                <div className={styles.row}>
                    <label>Active Employees</label>
                    <span>{EMPLOYEE_SUMMARY.activeEmployees.toLocaleString()}</span>
                </div>

                <div className={styles.row}>
                    <label>New Hires</label>
                    <span>{EMPLOYEE_SUMMARY.newHires}</span>
                </div>
                <div className={styles.row}>
                    <label>Exits</label>
                    <span>{EMPLOYEE_SUMMARY.exits}</span>
                </div>
            </div>

            {/* Action Items */}
            <div className={styles.card}>
                <h4 className={styles.cardTitle}>Action Items</h4>
                {ACTION_ITEMS.map(item => (
                    <button key={item.id} className={styles.actionBtn}>
                        <span className="material-icons" style={{ fontSize: '18px', color: 'var(--color-ink-muted)' }}>{item.icon}</span>
                        <span>{item.label}</span>
                    </button>
                ))}
            </div>
        </div>
    );
};

export default SummaryCards;
