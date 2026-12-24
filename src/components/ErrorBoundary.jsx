import React from 'react';

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null, errorInfo: null };
    }

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error, errorInfo) {
        console.error('=== TEAM PAGE ERROR ===');
        console.error('Error:', error);
        console.error('Error Message:', error.message);
        console.error('Error Stack:', error.stack);
        console.error('Component Stack:', errorInfo.componentStack);
        console.error('======================');

        // Auto-reload once on chunk load failures (stale cache after deploy)
        if (
            error.message &&
            (error.message.includes('Failed to fetch dynamically imported module') ||
             error.message.includes('Loading chunk') ||
             error.message.includes('Loading CSS chunk'))
        ) {
            const hasReloaded = sessionStorage.getItem('chunk_error_reload');
            if (!hasReloaded) {
                sessionStorage.setItem('chunk_error_reload', '1');
                window.location.reload();
                return;
            }
            sessionStorage.removeItem('chunk_error_reload');
        }

        this.setState({ error, errorInfo });
    }

    render() {
        if (this.state.hasError) {
            const isChunkError = this.state.error?.message?.includes('Failed to fetch dynamically imported module') ||
                                 this.state.error?.message?.includes('Loading chunk');

            return (
                <div style={{ padding: '20px', backgroundColor: '#fee2e2', border: '2px solid #dc2626', margin: '20px', borderRadius: '8px' }}>
                    <h2 style={{ color: '#dc2626', marginBottom: '15px' }}>
                        {isChunkError ? 'New Version Available' : 'Team Page Error'}
                    </h2>
                    <div style={{ backgroundColor: '#fff', padding: '15px', border: '1px solid #ccc', marginBottom: '15px', borderRadius: '4px' }}>
                        {isChunkError ? (
                            <p style={{ marginBottom: '10px' }}>
                                A new version of the application has been deployed. Please reload the page to get the latest version.
                            </p>
                        ) : (
                            <>
                                <p style={{ marginBottom: '10px' }}><strong>Error:</strong> {this.state.error && this.state.error.toString()}</p>
                                <p style={{ marginBottom: '10px' }}><strong>Message:</strong> {this.state.error && this.state.error.message}</p>

                                <details open style={{ marginTop: '15px' }}>
                                    <summary style={{ cursor: 'pointer', fontWeight: 'bold', marginBottom: '10px' }}>Error Stack</summary>
                                    <pre style={{
                                        whiteSpace: 'pre-wrap',
                                        fontSize: '12px',
                                        backgroundColor: '#f5f5f5',
                                        padding: '10px',
                                        overflow: 'auto',
                                        border: '1px solid #ddd',
                                        borderRadius: '4px'
                                    }}>
                                        {this.state.error && this.state.error.stack}
                                    </pre>
                                </details>

                                <details open style={{ marginTop: '15px' }}>
                                    <summary style={{ cursor: 'pointer', fontWeight: 'bold', marginBottom: '10px' }}>Component Stack</summary>
                                    <pre style={{
                                        whiteSpace: 'pre-wrap',
                                        fontSize: '12px',
                                        backgroundColor: '#f5f5f5',
                                        padding: '10px',
                                        overflow: 'auto',
                                        border: '1px solid #ddd',
                                        borderRadius: '4px'
                                    }}>
                                        {this.state.errorInfo && this.state.errorInfo.componentStack}
                                    </pre>
                                </details>
                            </>
                        )}
                    </div>
                    <button
                        onClick={() => window.location.reload()}
                        style={{
                            padding: '10px 20px',
                            fontSize: '14px',
                            cursor: 'pointer',
                            backgroundColor: isChunkError ? '#2563eb' : '#dc2626',
                            color: 'white',
                            border: 'none',
                            borderRadius: '4px'
                        }}
                    >
                        Reload Page
                    </button>
                    {!isChunkError && (
                        <p style={{ marginTop: '15px', fontSize: '12px', color: '#666' }}>
                            ℹ️ Check the browser console (F12) for additional details.
                        </p>
                    )}
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
