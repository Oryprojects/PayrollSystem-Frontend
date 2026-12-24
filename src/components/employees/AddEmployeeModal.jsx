import React, { useState } from 'react';
import { X } from 'lucide-react';
import { C, GRADIENT, fonts, Button } from '../ui-kit';

/* Aspiring Intelligence modal styling — visual layer only, logic unchanged. */
const m = {
    overlay: {
        position: 'fixed', inset: 0, background: 'rgba(12,28,54,0.55)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 9999, padding: '1.5rem', backdropFilter: 'blur(2px)',
    },
    modal: {
        background: C.white, borderRadius: 16, width: '100%', maxWidth: 640,
        maxHeight: '92vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
        boxShadow: '0 30px 70px rgba(12,28,54,0.3)',
    },
    header: {
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '18px 26px', background: C.navy, flexShrink: 0,
    },
    title: {
        fontFamily: fonts.display, fontSize: '1.1rem', fontWeight: 700,
        color: '#fff', letterSpacing: '-0.01em', margin: 0,
    },
    closeBtn: {
        background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)',
        color: 'rgba(255,255,255,0.8)', cursor: 'pointer', padding: 7, borderRadius: 10,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
    },
    hairline: { height: 3, background: GRADIENT, flexShrink: 0 },
    content: { flex: 1, overflowY: 'auto', padding: '20px 26px', background: C.bg },
    sectionTitle: {
        ...{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase' },
        color: C.blue, margin: '18px 0 12px',
    },
    row: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 },
    field: { display: 'flex', flexDirection: 'column', gap: 5 },
    label: { fontSize: '0.72rem', fontWeight: 700, color: C.textMid, textTransform: 'uppercase', letterSpacing: '0.06em' },
    required: { color: C.red },
    input: {
        padding: '10px 12px', background: C.white, border: `1.5px solid ${C.border}`,
        borderRadius: 10, color: C.text, fontSize: '0.86rem', fontWeight: 500,
        fontFamily: 'inherit', outline: 'none', transition: 'border-color 0.15s, box-shadow 0.15s',
    },
    footer: {
        display: 'flex', gap: 12, justifyContent: 'flex-end', padding: '14px 26px',
        borderTop: `1px solid ${C.border}`, background: C.white, flexShrink: 0,
    },
};

const focusOn = (e) => { e.target.style.borderColor = C.blue; e.target.style.boxShadow = '0 0 0 3px rgba(27,111,194,0.14)'; };
const focusOff = (e) => { e.target.style.borderColor = C.border; e.target.style.boxShadow = 'none'; };

const AddEmployeeModal = ({ isOpen, onClose, onAdd }) => {
    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        email: '',
        role: '',
        dept: '',
        joinDate: new Date().toISOString().split('T')[0],
        salary: ''
    });

    const [loading, setLoading] = useState(false);

    if (!isOpen) return null;

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        // Simulate API call delay
        await new Promise(resolve => setTimeout(resolve, 800));

        const newEmployee = {
            id: `EMP${Math.floor(Math.random() * 1000)}`, // Mock ID logic
            name: `${formData.firstName} ${formData.lastName}`,
            email: formData.email,
            role: formData.role,
            dept: formData.dept,
            joinDate: formData.joinDate,
            salary: parseInt(formData.salary),
            status: 'Active'
        };

        onAdd(newEmployee);
        setLoading(false);
        onClose();

        // Reset form
        setFormData({
            firstName: '',
            lastName: '',
            email: '',
            role: '',
            dept: '',
            joinDate: new Date().toISOString().split('T')[0],
            salary: ''
        });
    };

    return (
        <div style={m.overlay} onClick={onClose}>
            <div style={m.modal} onClick={e => e.stopPropagation()}>
                <div style={m.header}>
                    <h2 style={m.title}>Add New Employee</h2>
                    <button style={m.closeBtn} onClick={onClose}>
                        <X size={18} />
                    </button>
                </div>
                <div style={m.hairline} />

                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
                    <div style={m.content}>
                        <div style={{ ...m.sectionTitle, marginTop: 0 }}>Personal Details</div>
                        <div style={m.row}>
                            <div style={m.field}>
                                <label style={m.label}>First Name <span style={m.required}>*</span></label>
                                <input
                                    style={m.input} onFocus={focusOn} onBlur={focusOff}
                                    name="firstName"
                                    value={formData.firstName}
                                    onChange={handleChange}
                                    required
                                    placeholder="e.g. John"
                                />
                            </div>
                            <div style={m.field}>
                                <label style={m.label}>Last Name <span style={m.required}>*</span></label>
                                <input
                                    style={m.input} onFocus={focusOn} onBlur={focusOff}
                                    name="lastName"
                                    value={formData.lastName}
                                    onChange={handleChange}
                                    required
                                    placeholder="e.g. Doe"
                                />
                            </div>
                        </div>
                        <div style={{ ...m.row, gridTemplateColumns: '1fr' }}>
                            <div style={m.field}>
                                <label style={m.label}>Email Address <span style={m.required}>*</span></label>
                                <input
                                    style={m.input} onFocus={focusOn} onBlur={focusOff}
                                    type="email"
                                    name="email"
                                    value={formData.email}
                                    onChange={handleChange}
                                    required
                                    placeholder="john.doe@company.com"
                                />
                            </div>
                        </div>

                        <div style={m.sectionTitle}>Employment Details</div>
                        <div style={m.row}>
                            <div style={m.field}>
                                <label style={m.label}>Department <span style={m.required}>*</span></label>
                                <select
                                    style={{ ...m.input, cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff}
                                    name="dept"
                                    value={formData.dept}
                                    onChange={handleChange}
                                    required
                                >
                                    <option value="">Select Department</option>
                                    <option value="Engineering">Engineering</option>
                                    <option value="Human Resources">Human Resources</option>
                                    <option value="Design">Design</option>
                                    <option value="Marketing">Marketing</option>
                                    <option value="Sales">Sales</option>
                                    <option value="Finance">Finance</option>
                                    <option value="IT">IT</option>
                                </select>
                            </div>
                            <div style={m.field}>
                                <label style={m.label}>Job Title / Role <span style={m.required}>*</span></label>
                                <input
                                    style={m.input} onFocus={focusOn} onBlur={focusOff}
                                    name="role"
                                    value={formData.role}
                                    onChange={handleChange}
                                    required
                                    placeholder="e.g. Senior Developer"
                                />
                            </div>
                        </div>

                        <div style={m.row}>
                            <div style={m.field}>
                                <label style={m.label}>Date of Joining <span style={m.required}>*</span></label>
                                <input
                                    style={m.input} onFocus={focusOn} onBlur={focusOff}
                                    type="date"
                                    name="joinDate"
                                    value={formData.joinDate}
                                    onChange={handleChange}
                                    required
                                />
                            </div>
                            <div style={m.field}>
                                <label style={m.label}>Annual CTC (₹) <span style={m.required}>*</span></label>
                                <input
                                    style={{ ...m.input, fontFamily: fonts.mono, fontVariantNumeric: 'tabular-nums' }}
                                    onFocus={focusOn} onBlur={focusOff}
                                    type="number"
                                    name="salary"
                                    value={formData.salary}
                                    onChange={handleChange}
                                    min="0"
                                    required
                                    placeholder="e.g. 1200000"
                                />
                            </div>
                        </div>
                    </div>

                    <div style={m.footer}>
                        <Button variant="ghost" type="button" onClick={onClose} disabled={loading}>Cancel</Button>
                        <Button variant="primary" type="submit" disabled={loading} style={{ opacity: loading ? 0.7 : 1 }}>
                            {loading ? 'Adding...' : 'Add Employee'}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default AddEmployeeModal;
