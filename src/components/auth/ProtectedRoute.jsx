import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const ProtectedRoute = ({ children, requiredRole }) => {
    const { user, loading } = useAuth();
    const location = useLocation();



    if (loading) {
        // Show a loading spinner or nothing while checking auth status
        return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', color: '#64748b' }}>Loading...</div>;
    }

    if (!user) {
        // Redirect to login page, but save the intended location
        return <Navigate to="/auth" state={{ from: location }} replace />;
    }

    if (requiredRole && user.role?.toLowerCase() !== requiredRole.toLowerCase()) {
        // User logged in but unauthorized for this route
        // Redirect to their appropriate dashboard
        const userRole = user.role?.toLowerCase();

        if (userRole === 'admin') {
            return <Navigate to="/admin" replace />;
        } else if (userRole === 'hr') {
            return <Navigate to="/hr" replace />;
        } else if (userRole === 'manager') {
            return <Navigate to="/manager" replace />;
        } else {
            return <Navigate to="/employee" replace />;
        }
    }

    return children;
};

export default ProtectedRoute;
