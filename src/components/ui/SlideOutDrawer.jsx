import React, { useEffect, useRef } from 'react';

const SlideOutDrawer = ({ isOpen, onClose, title, subtitle, children, footer, width = '480px', headerRight }) => {
  const drawerRef = useRef(null);

  // Handle escape key and focus trap
  useEffect(() => {
    if (!isOpen) return;

    const originalStyle = window.getComputedStyle(document.body).overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
      
      // Basic focus trap handling
      if (e.key === 'Tab' && drawerRef.current) {
        const focusable = drawerRef.current.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        const firstElement = focusable[0];
        const lastElement = focusable[focusable.length - 1];

        if (e.shiftKey && document.activeElement === firstElement) {
          e.preventDefault();
          lastElement.focus();
        } else if (!e.shiftKey && document.activeElement === lastElement) {
          e.preventDefault();
          firstElement.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    // Auto focus the close button when opened
    if (drawerRef.current) {
      const closeBtn = drawerRef.current.querySelector('button');
      if (closeBtn) closeBtn.focus();
    }

    return () => {
      document.body.style.overflow = originalStyle;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div 
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0,
          background: 'rgba(0,0,0,0.3)',
          zIndex: 9999,
          animation: 'fadeIn 0.25s ease-out'
        }}
        aria-hidden="true"
      />

      {/* Drawer Panel */}
      <div 
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        style={{
          position: 'fixed', top: 0, bottom: 0, right: 0,
          width: width, maxWidth: '100vw',
          background: 'var(--color-surface)',
          boxShadow: '-4px 0 15px rgba(0,0,0,0.1)',
          zIndex: 10000,
          display: 'flex', flexDirection: 'column',
          transform: 'translateX(0)',
          animation: 'slideInRight 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
        }}
      >
        {/* Header Section */}
        <div style={{
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
          padding: '24px 24px',
          background: 'linear-gradient(135deg, #1e2340 0%, #2d3561 100%)',
          flexShrink: 0
        }}>
          <div style={{ flex: 1, minWidth: 0, paddingRight: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <h2 id="drawer-title" style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: '#fff', wordBreak: 'break-word', lineHeight: 1.3 }}>
                {title}
              </h2>
              {headerRight}
            </div>
            {subtitle && (
              <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'rgba(255,255,255,0.7)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button 
            onClick={onClose}
            aria-label="Close drawer"
            style={{
              background: 'rgba(255,255,255,0.1)', border: 'none', cursor: 'pointer',
              width: '32px', height: '32px', borderRadius: '50%',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff', transition: 'all 0.2s', padding: 0, flexShrink: 0
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.2)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; }}
          >
            <span className="material-icons" style={{ fontSize: '18px' }}>close</span>
          </button>
        </div>

        {/* Body Section */}
        <div style={{
          flex: 1, overflowY: 'auto', padding: '0 24px 24px',
          scrollbarWidth: 'thin', scrollbarColor: 'rgba(0,0,0,0.2) transparent'
        }}>
          {children}
        </div>

        {/* Footer Section */}
        {footer && (
          <div style={{
            padding: '16px 20px',
            borderTop: '1px solid var(--color-hairline)',
            background: '#fafafa',
            display: 'flex', justifyContent: 'flex-end', gap: '12px',
            flexShrink: 0
          }}>
            {footer}
          </div>
        )}
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideInRight {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
      `}</style>
    </>
  );
};

export default SlideOutDrawer;
