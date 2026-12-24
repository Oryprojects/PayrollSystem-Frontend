import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';

import api from '../services/api';
import { useAuth } from './AuthContext';

const CompanyDataContext = createContext();

export const useCompanyData = () => {
    const context = useContext(CompanyDataContext);
    if (!context) {
        throw new Error('useCompanyData must be used within CompanyDataProvider');
    }
    return context;
};

export const CompanyDataProvider = ({ children }) => {
    // ============= EMPLOYEES DATA =============
    const [employees, setEmployees] = useState([]);
    const [loading, setLoading] = useState(true);
    const [companySettings, setCompanySettings] = useState(null);

    // Auth gates the fetch. This provider wraps the whole app (incl. the login page),
    // so a mount-time fetch fires BEFORE login → no token → backend 403 → empty list
    // that never recovers (the old effect had an empty dep array and never refetched).
    // Keying on the authenticated user means we fetch with a token, and refetch on login.
    const { user, loading: authLoading } = useAuth();

    useEffect(() => {
        // Wait for auth to finish initialising before deciding anything.
        if (authLoading) return;

        // Logged out (or pre-login): nothing to load, and a tokenless call would 403.
        if (!user) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setEmployees([]);
            setCompanySettings(null);
            setLoading(false);
            return;
        }

        let cancelled = false;
        const role = (user.role || '').toUpperCase();
        const canFetchEmployees = role === 'ADMIN' || role === 'HR';
        const canFetchSettings = role === 'ADMIN' || role === 'HR' || role === 'MANAGER';

        const fetchData = async () => {
            setLoading(true);

            // Fetch employees for roles with employee master permissions (HR / Admin)
            if (canFetchEmployees) {
                try {
                    const empRes = await api.get('/employees');
                    if (!cancelled && Array.isArray(empRes.data)) {
                        setEmployees(empRes.data);
                    }
                } catch (error) {
                    if (!cancelled && error.response?.status !== 403) {
                        console.error("Failed to fetch employees", error);
                    }
                }
            }

            // GET /settings/public is permitAll() and carries feature-flag fields for all roles
            try {
                const publicRes = await api.get('/settings/public');
                if (!cancelled && publicRes.data) {
                    setCompanySettings(prev => ({ ...prev, ...publicRes.data }));
                }
            } catch (error) {
                if (!cancelled) console.error("Failed to fetch public company settings", error);
            }

            // GET /settings is HR/ADMIN/MANAGER-only server-side
            if (canFetchSettings) {
                try {
                    const settingsRes = await api.get('/settings');
                    if (!cancelled && settingsRes.data) {
                        setCompanySettings(prev => ({ ...prev, ...settingsRes.data }));
                    }
                } catch (error) {
                    if (!cancelled && error.response?.status !== 403) {
                        console.error("Failed to fetch company settings", error);
                    }
                }
            }

            if (!cancelled) setLoading(false);
        };
        fetchData();

        return () => { cancelled = true; };
    }, [user, authLoading]);

    // Refetch the employee list on demand — pages call this on mount and after
    // any mutation (add/edit/delete), because a once-per-login snapshot kept
    // showing deleted employees until the next re-login.
    const refreshEmployees = useCallback(async () => {
        const role = (user?.role || '').toUpperCase();
        if (role !== 'ADMIN' && role !== 'HR') return null;
        try {
            const empRes = await api.get('/employees');
            if (Array.isArray(empRes.data)) setEmployees(empRes.data);
            return empRes.data;
        } catch (error) {
            console.error("Failed to refresh employees", error);
            return null;
        }
    }, [user?.role]);

    // Auto-sync employee updates across context and tabs
    useEffect(() => {
        const handleSync = () => {
            const role = (user?.role || '').toUpperCase();
            if (role === 'ADMIN' || role === 'HR') {
                refreshEmployees();
            }
        };
        window.addEventListener('employee-updated', handleSync);
        const handleStorage = (e) => {
            if (e.key === 'ofps_employee_updated') {
                handleSync();
            }
        };
        window.addEventListener('storage', handleStorage);
        return () => {
            window.removeEventListener('employee-updated', handleSync);
            window.removeEventListener('storage', handleStorage);
        };
    }, [user?.role, refreshEmployees]);

    const updateSettings = async (newSettings) => {
        try {
            const response = await api.put('/settings', newSettings);
            // The backend returns a response object { message, settings }
            const savedSettings = response.data.settings || response.data;
            setCompanySettings(savedSettings);
            return savedSettings;
        } catch (error) {
            console.error("Failed to update settings in context", error);
            throw error;
        }
    };

    // ============= DELETED EMPLOYEES (DRAFT BOX) =============
    // Derived state: Employees with status 'Inactive' are considered "Deleted" (Soft Delete)
    const deletedEmployees = employees.filter(e => e.status === 'Inactive');

    // ============= ATTENDANCE DATA =============
    const activeEmpsCount = employees.filter(e => e.status === 'Active').length;

    const attendance = {
        today: {
            present: activeEmpsCount,
            absent: 0,
            total: activeEmpsCount,
            percentage: 100
        },
        weekly: [
            { day: 'Mon', present: activeEmpsCount, absent: 0 },
            { day: 'Tue', present: activeEmpsCount, absent: 0 },
            { day: 'Wed', present: activeEmpsCount, absent: 0 },
            { day: 'Thu', present: activeEmpsCount, absent: 0 },
            { day: 'Fri', present: activeEmpsCount, absent: 0 },
        ]
    };

    // ============= TASKS DATA =============
    const [tasks, setTasks] = useState([
        { id: 1, title: 'Q4 Sales Dashboard', assignedTo: 'Alice Chen', assignedToId: 'EMP001', priority: 'High', status: 'In Progress', dueDate: '2024-11-15' },
        { id: 2, title: 'Client Onboarding Flow', assignedTo: 'Bob Smith', assignedToId: 'EMP002', priority: 'Medium', status: 'In Progress', dueDate: '2024-11-20' },
    ]);

    // ============= PAYROLL DATA =============
    const [payrollData] = useState({
        monthlyTotal: 1200000,
        lastPayRun: { period: 'October 2024', amount: 1180000, date: '2024-10-31', status: 'Completed' },
        previousPayRuns: []
    });

    // ============= COMPANY STATS =============
    const companyStats = {
        totalEmployees: employees.length,
        activeEmployees: activeEmpsCount,
        departments: [...new Set((employees || []).filter(e => e && e.department).map(e => e.department))],
        departmentCounts: (employees || []).filter(e => e && e.department).reduce((acc, emp) => {
            acc[emp.department] = (acc[emp.department] || 0) + 1;
            return acc;
        }, {}),
    };

    // ============= ACTIONS =============
    const addTask = (task) => {
        setTasks([{ id: Date.now(), ...task, status: 'Pending' }, ...tasks]);
    };

    const updateTaskStatus = (taskId, newStatus) => {
        setTasks(tasks.map(t => t.id === taskId ? { ...t, status: newStatus } : t));
    };

    const addEmployee = async (employee) => {
        try {
            const response = await api.post('/employees', employee);
            const newEmployee = response.data;
            setEmployees(prev => [...prev, newEmployee]);

            // Registration whitelist is synced server-side on employee create.
            return newEmployee;
        } catch (error) {
            console.error("API Error adding employee", error);
            throw error;
        }
    };

    const updateEmployee = async (employeeId, updates) => {
        try {
            // Note: Currently backend endpoint is /api/employees/{id} which expects ID as Long
            // Our frontend might be passing string IDs if they are from legacy data, need to ensure ID is correct.
            const response = await api.put(`/employees/${employeeId}`, updates);
            const updatedEmployee = response.data;

            setEmployees(employees.map(emp =>
                emp.id === employeeId ? updatedEmployee : emp
            ));
            return updatedEmployee;
        } catch (error) {
            console.error("API Error updating employee", error);
            throw error;
        }
    };

    const deleteEmployee = async (employeeId) => {
        // Soft Delete (Deactivate)
        try {
            await updateEmployee(employeeId, { status: 'Inactive' });
        } catch (error) {
            console.error("API Error deactivating employee", error);
            throw error;
        }
    };

    const restoreEmployee = async (employeeId) => {
        // Restore (Activate)
        try {
            await updateEmployee(employeeId, { status: 'Active' });
        } catch (error) {
            console.error("API Error restoring employee", error);
            throw error;
        }
    };

    const permanentlyDeleteEmployee = async (employeeId) => {
        // Hard Delete
        try {
            await api.delete(`/employees/${employeeId}`);

            // Remove from local state
            setEmployees(prev => prev.filter(emp => emp.id !== employeeId));
        } catch (error) {
            console.error("API Error deleting employee permanently", error);
            toast.error("Failed to delete employee permanently. Please try again.");
        }
    };

    const value = {
        employees,
        loading,         // was missing: consumers need this to wait for data
        refreshEmployees,
        deletedEmployees,
        attendance,
        tasks,
        payrollData,
        companyStats,
        companySettings,
        updateSettings,
        addTask,
        updateTaskStatus,
        addEmployee,
        updateEmployee,
        deleteEmployee,
        restoreEmployee,
        permanentlyDeleteEmployee,
    };

    return (
        <CompanyDataContext.Provider value={value}>
            {children}
        </CompanyDataContext.Provider>
    );
};
