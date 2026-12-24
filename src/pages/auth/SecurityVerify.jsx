import React, { useEffect, useState } from 'react';
import { getSecurityQuestions, verifySecurityAnswers } from '../../utils/emailService';
import styles from './AuthPage.module.css';

/**
 * Forgot-password step — verify identity by answering preset security questions.
 *
 * ⚠️ Backend for GET /api/auth/security-questions and
 * POST /api/auth/verify-security-answers is MISSING (flagged in emailService.js).
 * Until it exists this screen shows an honest "not available" state and offers
 * the fully-working Email OTP path instead. Nothing is faked.
 */
const SecurityVerify = ({ email, onVerified, onUseOtpInstead, onBack }) => {
    const [questions, setQuestions] = useState(null);   // null = loading
    const [unavailable, setUnavailable] = useState(false);
    const [answers, setAnswers] = useState({});
    const [error, setError] = useState('');
    const [verifying, setVerifying] = useState(false);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const result = await getSecurityQuestions(email);
            if (cancelled) return;
            if (result.success && result.questions.length > 0) {
                setQuestions(result.questions);
            } else {
                setUnavailable(true);
                setError(result.message || 'Security-question recovery is not available yet.');
            }
        })();
        return () => { cancelled = true; };
    }, [email]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (questions.some(q => !answers[q]?.trim())) { setError('Please answer every question.'); return; }

        setVerifying(true);
        setError('');
        const result = await verifySecurityAnswers(email,
            questions.map(q => ({ question: q, answer: answers[q].trim() })));
        setVerifying(false);

        if (result.success) onVerified();
        else setError(result.message);
    };

    return (
        <div className={styles.authContainer}>
            <div className={styles.verificationWrapper}>
                <div className={styles.verificationCard}>
                    <div className={styles.verificationHeader}>
                        <div className={styles.emailIcon}>
                            <i className="material-icons">quiz</i>
                        </div>
                        <h2>Security Verification</h2>
                        <p>Answer your security questions for</p>
                        <strong>{email}</strong>
                    </div>

                    {questions === null && !unavailable && (
                        <p style={{ textAlign: 'center' }}>
                            <span className={styles.spinner}></span> Loading your questions...
                        </p>
                    )}

                    {unavailable && (
                        <>
                            <div className={styles.errorMessage}>
                                <i className="material-icons">error_outline</i>
                                {error}
                            </div>
                            <button
                                onClick={onUseOtpInstead}
                                className={`${styles.submitButton} ${styles.verifyButton}`}
                            >
                                Use Email OTP Instead
                            </button>
                        </>
                    )}

                    {questions !== null && !unavailable && (
                        <form onSubmit={handleSubmit}>
                            {questions.map((q, i) => (
                                <div key={q}>
                                    <p style={{ textAlign: 'left', marginTop: 18, fontSize: 14 }}>{q}</p>
                                    <div className={styles.fieldWrapper}>
                                        <input
                                            type="text"
                                            value={answers[q] || ''}
                                            onChange={(e) => { setAnswers({ ...answers, [q]: e.target.value }); setError(''); }}
                                            placeholder=" "
                                            required
                                        />
                                        <label>Answer {i + 1}</label>
                                        <i className="material-icons">edit</i>
                                    </div>
                                </div>
                            ))}

                            {error && (
                                <div className={styles.errorMessage}>
                                    <i className="material-icons">error_outline</i>
                                    {error}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={verifying}
                                className={`${styles.submitButton} ${styles.verifyButton}`}
                            >
                                {verifying ? (<><span className={styles.spinner}></span>Verifying...</>) : 'Verify & Continue'}
                            </button>
                        </form>
                    )}

                    <button onClick={onBack} className={styles.backButton}>
                        <i className="material-icons">arrow_back</i>
                        Back
                    </button>
                </div>
            </div>
        </div>
    );
};

export default SecurityVerify;
