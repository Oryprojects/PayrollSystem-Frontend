import React, { useState } from 'react';
import styles from './AttendanceCalendar.module.css';

const AttendanceCalendar = ({ attendanceData }) => {
    const today = new Date();
    const [currentDate, setCurrentDate] = useState(new Date());

    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayOfMonth = new Date(year, month, 1).getDay();

    const handlePrevMonth = () => {
        setCurrentDate(new Date(year, month - 1, 1));
    };

    const handleNextMonth = () => {
        setCurrentDate(new Date(year, month + 1, 1));
    };

    // Helper to format date as YYYY-MM-DD for looking up status
    const formatDateKey = (day) => {
        const m = String(month + 1).padStart(2, '0');
        const d = String(day).padStart(2, '0');
        return `${year}-${m}-${d}`;
    };

    const getStatusForDate = (day) => {
        const dateKey = formatDateKey(day);
        const record = attendanceData.find(d => d.date === dateKey);
        return record ? record.status : null;
    };

    const renderDays = () => {
        const days = [];
        for (let i = 0; i < firstDayOfMonth; i++) {
            days.push(<div key={`empty-${i}`} className={styles.emptyCell}></div>);
        }

        for (let d = 1; d <= daysInMonth; d++) {
            const dateObj = new Date(year, month, d);
            dateObj.setHours(0, 0, 0, 0);
            const isToday = dateObj.toDateString() === today.toDateString();

            const status = getStatusForDate(d);
            let statusClass = '';
            if (status === 'Present') statusClass = styles.present;
            else if (status === 'Absent') statusClass = styles.absent;
            else if (status === 'Late') statusClass = styles.late;
            else if (status === 'Half Day') statusClass = styles['half-day'];

            days.push(
                <div key={d} className={`${styles.dateCell} ${isToday ? styles.today : ''}`}>
                    <span>{d}</span>
                    {status && <div className={`${styles.statusDot} ${statusClass}`}></div>}
                </div>
            );
        }
        return days;
    };

    const monthNames = ["January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];

    return (
        <div className={styles.calendarContainer}>
            <div className={styles.header}>
                <button className={styles.navBtn} onClick={handlePrevMonth}>
                    <span className="material-icons" style={{ fontSize: '18px' }}>chevron_left</span>
                </button>
                <div className={styles.monthTitle}>
                    {monthNames[month]} {year}
                </div>
                <button className={styles.navBtn} onClick={handleNextMonth}>
                    <span className="material-icons" style={{ fontSize: '18px' }}>chevron_right</span>
                </button>
            </div>

            <div className={styles.daysGrid}>
                <div className={styles.dayLabel}>Su</div>
                <div className={styles.dayLabel}>Mo</div>
                <div className={styles.dayLabel}>Tu</div>
                <div className={styles.dayLabel}>We</div>
                <div className={styles.dayLabel}>Th</div>
                <div className={styles.dayLabel}>Fr</div>
                <div className={styles.dayLabel}>Sa</div>
            </div>

            <div className={styles.dateGrid}>
                {renderDays()}
            </div>

            <div className={styles.legend}>
                <div className={styles.legendItem}>
                    <div className={`${styles.statusDot} ${styles.present}`}></div> Present
                </div>
                <div className={styles.legendItem}>
                    <div className={`${styles.statusDot} ${styles.absent}`}></div> Absent
                </div>
                <div className={styles.legendItem}>
                    <div className={`${styles.statusDot} ${styles.late}`}></div> Late Arrival
                </div>
                <div className={styles.legendItem}>
                    <div className={`${styles.statusDot} ${styles['half-day']}`}></div> Half Day
                </div>
            </div>
        </div>
    );
};

export default AttendanceCalendar;
