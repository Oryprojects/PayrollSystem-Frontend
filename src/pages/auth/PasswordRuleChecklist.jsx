import React from 'react';
import styles from './AuthPage.module.css';
import { PASSWORD_RULES } from '../../utils/passwordPolicy';

/**
 * Live password-rule checklist. Purely presentational — parent passes the
 * current password string. The rules themselves (and the helpers that check a
 * password against them) live in utils/passwordPolicy.js.
 *
 * `compact` lays the rules out in two columns — used on the Sign Up card, which is a
 * fixed 600px tall on desktop and has no room for a five-row list under the fields.
 */
// inApp: the list sits on a themed card inside the app (employee Settings), not on the dark sign-in page.
const PasswordRuleChecklist = ({ password, compact = false, inApp = false }) => (
    <ul className={[styles.ruleChecklist, compact && styles.ruleChecklistCompact, inApp && styles.ruleChecklistInApp].filter(Boolean).join(' ')}>
        {PASSWORD_RULES.map(rule => {
            const ok = rule.test(password || '');
            return (
                <li key={rule.key} className={ok ? styles.ruleOk : undefined}>
                    <i className="material-icons">{ok ? 'check_circle' : 'radio_button_unchecked'}</i>
                    {rule.label}
                </li>
            );
        })}
    </ul>
);

export default PasswordRuleChecklist;
