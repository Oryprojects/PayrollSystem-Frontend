import React from 'react';
import { useLocation } from 'react-router-dom';

const Placeholder = () => {
    const location = useLocation();
    const pageName = location.pathname.split('/')[1] || 'Page';

    return (
        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--color-ink-muted)' }}>
            <span className="material-icons" style={{ fontSize: '48px', marginBottom: '16px' }}>construction</span>
            <h2>{pageName.charAt(0).toUpperCase() + pageName.slice(1)} Module</h2>
            <p>This module is currently under construction.</p>
        </div>
    );
};

export default Placeholder;
