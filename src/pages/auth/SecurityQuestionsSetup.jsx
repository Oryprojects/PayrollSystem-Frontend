import React, { useState } from 'react';
import { toast } from 'sonner';
import { setSecurityQuestions } from '../../utils/emailService';
import styles from './AuthPage.module.css';

const QUESTION_BANK = [
    "What was the name of your first school?",
    "What is your mother's maiden name?",
    "What was the name of your first pet?",
    "In which city were you born?",
    "What is the name of your favourite teacher?",
    "What was your childhood nickname?",
    "What is the name of the street you grew up on?",
];

/**
 * Signup step — set up 3 security questions (reference flow: after Create
 * Account, before Email Verification).
 *
 * ⚠️ Backend for POST /api/auth/security-questions is MISSING (flagged in
 * emailService.js). Submitting surfaces the server's honest error; "Skip for
 * now" continues to email verification without saving anything.
 */
const SecurityQuestionsSetup = ({ email, onContinue }) => {
    const [rows, setRows] = useState([
        { question: QUESTION_BANK[0], answer: '' },
        { question: QUESTION_BANK[1], answer: '' },
        { question: QUESTION_BANK[2], answer: '' },
    ]);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    const setRow = (i, field, value) => {
        setRows(rows.map((r, idx) => idx === i ? { ...r, [field]: value } : r));
        setError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const chosen = rows.map(r => r.question);
        if (new Set(chosen).size !== 3) { setError('Please choose three different questions.'); return; }
        if (rows.some(r => !r.answer.trim())) { setError('Please answer all three questions.'); return; }

        setSaving(true);
        const result = await setSecurityQuestions(email, rows.map(r => ({
            question: r.question, answer: r.answer.trim(),
        })));
        setSaving(false);

        if (result.success) {
            toast.success('Security questions saved.');
            onContinue();
        } else if (result.notImplemented) {
            // Honest: the backend endpoint does not exist yet. Do not pretend it saved.
            setError('Security questions are not available yet on the server — use "Skip for now".');
        } else {
            setError(result.message);
        }
    };

    return (
        <div className={styles.authContainer}>
            <div className={styles.verificationWrapper}>
                <div className={styles.verificationCard}>
                    <div className={styles.verificationHeader}>
                        <div className={styles.emailIcon}>
                            <i className="material-icons">quiz</i>
                        </div>
                        <h2>Set Up Security Questions</h2>
                        <p>Choose 3 questions to help recover your account</p>
                        <strong>{email}</strong>
                    </div>

                    <form onSubmit={handleSubmit}>
                        {rows.map((row, i) => (
                            <div key={i}>
                                <select
                                    className={styles.selectField}
                                    value={row.question}
                                    onChange={(e) => setRow(i, 'question', e.target.value)}
                                    required
                                >
                                    {QUESTION_BANK.map(q => (
                                        <option key={q} value={q}>{q}</option>
                                    ))}
                                </select>
                                <div className={styles.fieldWrapper}>
                                    <input
                                        type="text"
                                        value={row.answer}
                                        onChange={(e) => setRow(i, 'answer', e.target.value)}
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
                            disabled={saving}
                            className={`${styles.submitButton} ${styles.verifyButton}`}
                        >
                            {saving ? (<><span className={styles.spinner}></span>Saving...</>) : 'Continue to Email Verification'}
                        </button>
                    </form>

                    <button onClick={onContinue} className={styles.backButton}>
                        <i className="material-icons">skip_next</i>
                        Skip for now
                    </button>
                </div>
            </div>
        </div>
    );
};

export default SecurityQuestionsSetup;
