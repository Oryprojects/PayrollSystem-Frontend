import React, { useState } from 'react';
import { toast } from 'sonner';

import { read, utils } from 'xlsx';
import api from '../../services/api';
import { countEmployeeRows } from './bulkUploadRows';
import { C, GRADIENT, fonts, Button } from '../ui-kit';
import { Download, FileSpreadsheet, UploadCloud, X } from 'lucide-react';

/* Aspiring Intelligence modal styling — visual layer only, logic unchanged. */
const m = {
    overlay: {
        position: 'fixed', inset: 0, background: 'rgba(12,28,54,0.55)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 9999, padding: '1.5rem', backdropFilter: 'blur(2px)',
    },
    modal: {
        background: C.white, borderRadius: 16, width: '100%', maxWidth: 560,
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
    footer: {
        display: 'flex', gap: 12, justifyContent: 'flex-end', padding: '14px 26px',
        borderTop: `1px solid ${C.border}`, background: C.white, flexShrink: 0,
    },
};

const BulkUploadModal = ({ isOpen, onClose, onUpload }) => {
    const [file, setFile] = useState(null);
    const [validCount, setValidCount] = useState(0);
    const [isProcessing, setIsProcessing] = useState(false);
    // The server's answer, shown in the window until it is closed (a toast cut it to three notes).
    const [result, setResult] = useState(null);

    const handleFileChange = (e) => {
        const selectedFile = e.target.files[0];
        if (selectedFile) {
            setFile(selectedFile);
            parseAndCountRows(selectedFile);
        }
    };

    const parseAndCountRows = (file) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const data = new Uint8Array(e.target.result);
            const workbook = read(data, { type: 'array' });
            const sheet = workbook.Sheets[workbook.SheetNames[0]];
            const json = utils.sheet_to_json(sheet, { header: 1, defval: "" });
            setValidCount(countEmployeeRows(json));
        };
        reader.readAsArrayBuffer(file);
    };

    const handleUpload = async () => {
        if (!file || validCount === 0) return;

        setIsProcessing(true);
        const formData = new FormData();
        formData.append('file', file);

        try {
            const response = await api.post('/employees/bulk', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            if (response.status === 200) {
                const d = response.data || {};
                // a sheet whose every row was refused is not a success
                if (!d.total && (d.errors || []).length > 0) toast.error('No employees were imported.');
                else toast.success(`Upload finished: ${d.imported || 0} added, ${d.updated || 0} updated.`);
                setResult(d);
            }
        } catch (err) {
            console.error("Upload error:", err);
            toast.error(err.response?.data || "Error uploading file.");
        } finally {
            setIsProcessing(false);
        }
    };

    // Through services/api.js like every other request: it carries the sign-in (the template lists the managers, so it
    // is Admin-only) and uses the configured base URL.
    const downloadTemplate = async () => {
        try {
            const response = await api.get('/employees/template', { responseType: 'blob' });
            const url = URL.createObjectURL(response.data);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'Employee_Master_Template.xlsx';
            document.body.appendChild(link);
            link.click();
            link.remove();
            // not at once: some browsers are still reading the file when the click returns, and save nothing
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (e) {
            const status = e?.response?.status;
            toast.error(`Could not download the template${status ? ` (server answered ${status})` : ''}. `
                + (status === 401 || status === 403 ? 'Sign in as Admin again and retry.' : 'Please try again.'));
        }
    };

    // After an upload that saved someone, closing the window refreshes the list behind it.
    const close = () => {
        if (result && result.total > 0 && onUpload) onUpload(result);
        onClose();
    };

    if (!isOpen) return null;

    const notes = Array.isArray(result?.errors) ? result.errors : [];

    return (
        <div style={m.overlay}>
            <div style={m.modal}>
                <div style={m.header}>
                    <h2 style={m.title}>Bulk Upload Employees</h2>
                    <button style={m.closeBtn} onClick={close} aria-label="Close" disabled={isProcessing}>
                        <X size={18} />
                    </button>
                </div>
                <div style={m.hairline} />

                {result ? (
                <div style={m.content}>
                    <div style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 12, padding: '16px 18px', marginBottom: 16 }}>
                        <h3 style={{ fontFamily: fonts.display, fontSize: '0.92rem', fontWeight: 700, color: C.text, margin: '0 0 10px' }}>Upload finished</h3>
                        <ul style={{ margin: 0, paddingLeft: 18, color: C.textMid, fontSize: '0.86rem', lineHeight: 1.8 }}>
                            <li><b style={{ color: C.text }}>{result.imported || 0}</b> new employee{result.imported === 1 ? '' : 's'} added, <b style={{ color: C.text }}>{result.updated || 0}</b> updated.</li>
                            {(result.imported || 0) > 0 && (
                                <li><b style={{ color: C.text }}>{result.loginsCreated || 0}</b> login{result.loginsCreated === 1 ? '' : 's'} created; the welcome email with a temporary password went to <b style={{ color: C.text }}>{result.welcomeEmailsSent || 0}</b>. They set their own password at first sign-in.</li>
                            )}
                        </ul>
                    </div>
                    {notes.length > 0 && (
                        <div style={{ background: C.amberL, border: `1px solid ${C.amber}`, borderRadius: 12, padding: '14px 18px' }}>
                            <h3 style={{ fontFamily: fonts.display, fontSize: '0.88rem', fontWeight: 700, color: C.text, margin: '0 0 8px' }}>To look at ({notes.length})</h3>
                            <ul data-testid="upload-notes" style={{ margin: 0, paddingLeft: 18, color: C.text, fontSize: '0.82rem', lineHeight: 1.6, maxHeight: 260, overflowY: 'auto' }}>
                                {notes.map((n, i) => <li key={i}>{n}</li>)}
                            </ul>
                        </div>
                    )}
                </div>
                ) : (
                <div style={m.content}>
                    {/* Instructions */}
                    <div style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 12, padding: '16px 18px', marginBottom: 16 }}>
                        <h3 style={{ fontFamily: fonts.display, fontSize: '0.92rem', fontWeight: 700, color: C.text, margin: '0 0 10px' }}>Instructions</h3>
                        <ol style={{ margin: 0, paddingLeft: 18, color: C.textMid, fontSize: '0.85rem', lineHeight: 1.7 }}>
                            <li>Ensure you are using the correct <code style={{ fontFamily: fonts.mono, fontSize: '0.78rem', background: C.sunken, padding: '1px 6px', borderRadius: 6 }}>Employee_Master_Template.xlsx</code></li>
                            <li>Do not change or delete rows 1–4 (the title and the column headings).</li>
                            <li>Row 5 is an example: replace it with your first employee, or leave it (it is skipped) and start at Row 6.</li>
                            <li>New joiners: leave Employee ID blank, it is made from their initials (OF-IT-XX-000). Their row needs First Name, Last Name and Email. Give an ID only to update someone already on record.</li>
                            <li>Reporting Manager is required on every row: pick it from the dropdown in that column. Rows without one are not imported.</li>
                            <li>The columns are the Add Employee form's fields, with its dropdowns. Annual CTC fills itself from Monthly Gross Salary, as on the form.</li>
                            <li>A row missing another * field is still imported; the message after the upload lists what is missing. A blank cell never erases what is already saved.</li>
                            <li>Each new employee gets a login and the welcome email with a temporary password, as from Add Employee. People already in the system are not emailed.</li>
                        </ol>
                        <button onClick={downloadTemplate}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 7, marginTop: 12, padding: '8px 14px', borderRadius: 10, border: `1px solid ${C.blue}`, background: C.blueL, color: C.blueStrong, fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer', fontFamily: 'inherit' }}>
                            <Download size={14} />
                            Download Template
                        </button>
                    </div>

                    {/* Upload zone */}
                    <div style={{ textAlign: 'center' }}>
                        <input
                            type="file"
                            accept=".xlsx, .xls"
                            onChange={handleFileChange}
                            id="bulkFile"
                            style={{ display: 'none' }}
                        />
                        <label htmlFor="bulkFile" style={{
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8,
                            padding: '26px 18px', borderRadius: 12, cursor: 'pointer',
                            border: `1.5px dashed ${file ? C.green : C.blue}`,
                            background: file ? C.greenL : C.blueL,
                            color: file ? C.green : C.blue, fontWeight: 600, fontSize: '0.88rem',
                            transition: 'all .15s ease',
                        }}>
                            {file ? <FileSpreadsheet size={26} /> : <UploadCloud size={26} />}
                            {file ? file.name : 'Choose Data File'}
                            {!file && <span style={{ fontSize: '0.74rem', fontWeight: 500, color: C.muted }}>.xlsx or .xls</span>}
                        </label>
                        {file && (
                            <p style={{ marginTop: 12, fontSize: '0.86rem', color: C.textMid }}>
                                Located <b style={{ color: C.text, fontFamily: fonts.mono }}>{validCount}</b> valid employee rows.
                            </p>
                        )}
                    </div>
                </div>
                )}

                <div style={m.footer}>
                    {result ? (
                        <Button variant="cta" onClick={close}>Done</Button>
                    ) : (<>
                    <Button variant="ghost" onClick={onClose} disabled={isProcessing}>
                        Cancel
                    </Button>
                    <Button
                        variant="cta"
                        onClick={handleUpload}
                        disabled={validCount === 0 || isProcessing}
                        style={{ opacity: validCount === 0 || isProcessing ? 0.55 : 1 }}
                    >
                        {isProcessing ? 'Uploading... (sending welcome emails)' : `Upload ${validCount} Employees`}
                    </Button>
                    </>)}
                </div>
            </div>
        </div>
    );
};

export default BulkUploadModal;
