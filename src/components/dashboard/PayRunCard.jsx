import { useNavigate } from 'react-router-dom';
import styles from './DashboardComponents.module.css';
import { CURRENT_PAY_RUN } from '../../data/mockData';

const PayRunCard = () => {
    const navigate = useNavigate();
    const { month, status, employees, netPay, tax, grossPay } = CURRENT_PAY_RUN;

    const formatCurrency = (amount) => {
        return '₹' + amount.toLocaleString('en-IN', { minimumFractionDigits: 2 });
    };

    return (
        <div className={`${styles.card} ${styles.payRunCard}`}>
            <div className={styles.cardHeader}>
                <div className={styles.titleRow}>
                    <h3>Process Pay Run for {month}</h3>
                    <span className={styles.statusBadge}>{status}</span>
                </div>
                <button
                    className={styles.viewBtn}
                    onClick={() => navigate('/admin/payroll')}
                >
                    View Details
                </button>
            </div>

            <div className={styles.metricsGrid}>
                <div className={styles.metric}>
                    <label>Employee Details</label>
                    <div className={styles.value}>{employees}</div>
                    <small>Payroll Employees</small>
                </div>
                <div className={styles.metric}>
                    <label>Net Pay</label>
                    <div className={styles.value}>{formatCurrency(netPay)}</div>
                    <small>Total Net</small>
                </div>
                <div className={styles.metric}>
                    <label>Tax</label>
                    <div className={styles.value}>{formatCurrency(tax)}</div>
                    <small>Total Tax</small>
                </div>
                <div className={styles.metric}>
                    <label>Gross Pay</label>
                    <div className={styles.value}>{formatCurrency(grossPay)}</div>
                    <small>Total Gross</small>
                </div>
            </div>
        </div>
    );
};

export default PayRunCard;
