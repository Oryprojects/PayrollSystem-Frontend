import React from 'react';
import styles from './AuthPage.module.css';

/**
 * Forgot-password step — pick how to verify identity (reference flow).
 * Email OTP is fully wired to the real backend; Security Questions leads to a
 * screen whose backend is MISSING (flagged) and offers a way back to OTP.
 */
const ChooseVerificationMethod = ({ email, onChooseOtp, onChooseSecurity, onBack, busy }) => (
    <div className={styles.authContainer}>
        <div className={styles.verificationWrapper}>
            <div className={styles.verificationCard}>
                <div className={styles.verificationHeader}>
                    <div className={styles.emailIcon}>
                        <i className="material-icons">verified_user</i>
                    </div>
                    <h2>Choose Verification Method</h2>
                    <p>How would you like to verify it's you?</p>
                    <strong>{email}</strong>
                </div>

                <button className={styles.optionCard} onClick={onChooseOtp} disabled={busy}>
                    <i className="material-icons">mark_email_read</i>
                    <span>
                        Email OTP
                        <small>We'll email a 6-digit code to {email}</small>
                    </span>
                </button>

                <button className={styles.optionCard} onClick={onChooseSecurity} disabled={busy}>
                    <i className="material-icons">quiz</i>
                    <span>
                        Security Questions
                        <small>Answer the questions you set up at registration</small>
                    </span>
                </button>

                <button onClick={onBack} className={styles.backButton}>
                    <i className="material-icons">arrow_back</i>
                    Back to Sign In
                </button>
            </div>
        </div>
    </div>
);

export default ChooseVerificationMethod;
