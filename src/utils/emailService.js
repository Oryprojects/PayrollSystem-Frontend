import api from '../services/api';
import { apiErrorMessage, NETWORK_ERROR_MESSAGE } from './apiError';

/**
 * Email Service - Backend Integration
 * (Now securely forwards OTP logic to Java Spring Boot)
 */

/**
 * Send verification email via backend
 * @param {string} email - Recipient email
 * @returns {Promise<Object>} { success, message, emailFailed, rateLimited }.
 *   rateLimited = the server refused because a code was already mailed to this
 *   address under a minute ago. That earlier code is still valid for 10 minutes,
 *   so callers should carry on to the code screen rather than treat it as a failure.
 *   The day's limit of codes is NOT that case: it comes back as a failure with the server's wording.
 */
export const sendVerificationEmail = async (email) => {
    try {
        await api.post('/auth/send-otp', { email });
        return {
            success: true,
            message: 'Verification code sent successfully',
            emailFailed: false,
            rateLimited: false
        };
    } catch (error) {
        console.error("Failed to send OTP:", error);
        if (error.response?.status === 429) {
            // The day's codes are used up: nothing was sent, and waiting a minute will not help.
            const usedUp = error.response.data?.reason === 'daily-limit';
            return {
                success: false,
                rateLimited: !usedUp,
                emailFailed: usedUp,
                message: apiErrorMessage(error, 'Please wait a minute before requesting another code.')
            };
        }
        if (error.response?.status === 403) {
            // The server refuses addresses HR has not whitelisted (the form checks first, but the
            // endpoint is public). Its message is meant for the user, unlike a 5xx body.
            return {
                success: false,
                rateLimited: false,
                emailFailed: true,
                message: apiErrorMessage(error, 'This email is not authorized to register. Please contact HR.')
            };
        }
        return {
            success: false,
            rateLimited: false,
            emailFailed: true,
            // A 5xx body here is the raw exception text from the mail server — never show that.
            message: error.response
                ? 'Email sending failed - please try again or contact HR.'
                : NETWORK_ERROR_MESSAGE
        };
    }
};

/**
 * Verify the code entered by user
 * @param {string} email - User's email
 * @param {string} code - Code entered by user
 * @returns {Promise<Object>} Result object with success status
 */
export const verifyCode = async (email, code) => {
    try {
        await api.post('/auth/verify-otp', { email, otp: code });
        return {
            success: true,
            message: 'Email verified successfully!'
        };
    } catch (error) {
        console.error("Failed to verify OTP:", error);
        return {
            success: false,
            message: apiErrorMessage(error, 'Invalid verification code. Please try again.')
        };
    }
};

/**
 * Forgot password — ask the backend to email a reset code.
 * Backend responds generically whether or not the account exists.
 */
export const requestPasswordReset = async (email) => {
    try {
        const { data } = await api.post('/auth/forgot-password', { email });
        return { success: true, message: data?.message || 'If this email is registered, a reset code has been sent.' };
    } catch (error) {
        console.error("Failed to request password reset:", error);
        return { success: false, message: apiErrorMessage(error, 'Failed to send reset code. Please try again.') };
    }
};

/**
 * Verify a reset code WITHOUT consuming it (standalone code-entry page).
 * The OTP is only consumed when /reset-password sets the new password.
 */
export const verifyResetCode = async (email, code) => {
    try {
        const { data } = await api.post('/auth/verify-reset-code', { email, otp: code });
        return { success: true, message: data?.message || 'Code verified' };
    } catch (error) {
        console.error("Failed to verify reset code:", error);
        return { success: false, message: apiErrorMessage(error, 'Invalid verification code. Please try again.') };
    }
};

/**
 * Reset password with the emailed OTP.
 */
export const resetPasswordWithCode = async (email, code, newPassword) => {
    try {
        const { data } = await api.post('/auth/reset-password', { email, otp: code, newPassword });
        return { success: true, message: data?.message || 'Password reset successfully.' };
    } catch (error) {
        console.error("Failed to reset password:", error);
        return { success: false, message: apiErrorMessage(error, 'Failed to reset password. Please try again.') };
    }
};

// ═════════════════════════════════════════════════════════════════════════════
// SECURITY QUESTIONS — ⚠️ BACKEND MISSING (flagged).
// These call the routes the backend is expected to expose; until it does, they
// return the server's 404/405 as an honest error — nothing is faked client-side.
// Required backend (see AuthController):
//   POST /api/auth/security-questions          { email, answers: [{question, answer} ×3] }
//   GET  /api/auth/security-questions?email=…  → { questions: [q1, q2, q3] }
//   POST /api/auth/verify-security-answers     { email, answers: [{question, answer} ×3] }
//                                              → { success, message } (+ should mint a
//                                                one-shot reset authorization like the OTP path)
// ═════════════════════════════════════════════════════════════════════════════

export const setSecurityQuestions = async (email, answers) => {
    try {
        const { data } = await api.post('/auth/security-questions', { email, answers });
        return { success: true, message: data?.message || 'Security questions saved.' };
    } catch (error) {
        console.error("Failed to save security questions:", error);
        return {
            success: false,
            notImplemented: error.response?.status === 404 || error.response?.status === 405,
            message: error.response?.data?.message || 'Security questions could not be saved (feature not available yet).'
        };
    }
};

export const getSecurityQuestions = async (email) => {
    try {
        const { data } = await api.get(`/auth/security-questions?email=${encodeURIComponent(email)}`);
        return { success: true, questions: data?.questions || [] };
    } catch (error) {
        console.error("Failed to fetch security questions:", error);
        return {
            success: false,
            notImplemented: error.response?.status === 404 || error.response?.status === 405,
            message: error.response?.data?.message || 'Security-question recovery is not available yet.'
        };
    }
};

export const verifySecurityAnswers = async (email, answers) => {
    try {
        const { data } = await api.post('/auth/verify-security-answers', { email, answers });
        return { success: true, message: data?.message || 'Answers verified.' };
    } catch (error) {
        console.error("Failed to verify security answers:", error);
        return {
            success: false,
            notImplemented: error.response?.status === 404 || error.response?.status === 405,
            message: error.response?.data?.message || 'Security-question verification is not available yet.'
        };
    }
};

/**
 * Resend verification code
 * @param {string} email - User's email
 * @param {string} username - Username
 * @returns {Promise<Object>} Result object
 */
export const resendVerificationCode = async (email, username) => {
    return await sendVerificationEmail(email, username);
};
