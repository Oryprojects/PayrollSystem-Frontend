import React, { useState, useRef } from 'react';
import { toast } from 'sonner';
import styles from './PayrollImportModal.module.css';
import { StandardSaveBtn, StandardCancelBtn } from '../../../components/common/ActionBtns';
import api from '../../../services/api';

const PayrollImportModal = ({ isOpen, onClose, onSuccess }) => {
    const [file, setFile] = useState(null);
    const [importing, setImporting] = useState(false);
    const [result, setResult] = useState(null);
    const fileInputRef = useRef(null);

    const handleFileChange = (e) => {
        const selected = e.target.files[0];
        if (selected) {
            if (!selected.name.toLowerCase().endsWith('.xlsx')) {
                toast.error('Only .xlsx files are allowed');
                return;
            }
            setFile(selected);
            setResult(null); // Clear previous results when new file is selected
        }
    };

    const handleDrop = (e) => {
        e.preventDefault();
        const selected = e.dataTransfer.files[0];
        if (selected) {
            if (!selected.name.toLowerCase().endsWith('.xlsx')) {
                toast.error('Only .xlsx files are allowed');
                return;
            }
            setFile(selected);
            setResult(null);
        }
    };

    const handleDragOver = (e) => {
        e.preventDefault();
    };

    const handleImport = async () => {
        if (!file) return;

        setImporting(true);
        setResult(null);

        const formData = new FormData();
        formData.append('file', file);

        try {
            const response = await api.post('/admin/payroll/import-excel', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                }
            });

            setResult({
                success: true,
                data: response.data
            });
            toast.success('Payroll imported successfully!');
            if (onSuccess) onSuccess();

        } catch (error) {
            console.error("Import error", error);
            const msg = error.response?.data?.error || "Failed to import payroll data";
            toast.error(msg);
            setResult({
                success: false,
                error: msg
            });
        } finally {
            setImporting(false);
        }
    };

    const handleDownloadTemplate = async () => {
        try {
            const response = await api.get('/admin/payroll/import-template', { responseType: 'blob' });
            const downloadUrl = window.URL.createObjectURL(response.data);
            const a = document.createElement('a');
            a.href = downloadUrl;
            a.download = 'Payroll_Statement_Template.xlsx';
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(downloadUrl);
            a.remove();
        } catch (err) {
            toast.error('Error downloading template: ' + err.message);
        }
    };

    const resetState = () => {
        setFile(null);
        setResult(null);
        setImporting(false);
    };

    const handleClose = () => {
        resetState();
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className={styles.overlay}>
            <div className={styles.modal}>
                <div className={styles.header}>
                    <h2>Import Payroll from Excel</h2>
                    <button className={styles.closeBtn} onClick={handleClose} disabled={importing}>
                        <span className="material-icons">close</span>
                    </button>
                </div>

                <div className={styles.content}>
                    {!result ? (
                        <>
                            <div className={styles.instructions}>
                                <h3>Instructions:</h3>
                                <ol>
                                    <li>Download the standard payroll template.</li>
                                    <li>Fill in the payroll data for your employees (do not change headers).</li>
                                    <li>Ensure <strong>Emp Code</strong> matches the user IDs in the system.</li>
                                    <li>Upload the completed .xlsx file here.</li>
                                </ol>
                                <p style={{ fontSize: '0.82rem', color: 'var(--color-warning-text, #b45309)', margin: '0 0 1rem' }}>
                                    For backfilling closed history only (a month whose pay date has
                                    already passed) — the current or a future payroll cycle is refused,
                                    so this can never disturb the run in progress.
                                </p>
                                <button className={styles.templateBtn} onClick={handleDownloadTemplate}>
                                    <span className="material-icons">download</span>
                                    Download Template
                                </button>
                            </div>

                            <div 
                                className={styles.uploadSection}
                                onDrop={handleDrop}
                                onDragOver={handleDragOver}
                            >
                                <input
                                    type="file"
                                    accept=".xlsx"
                                    onChange={handleFileChange}
                                    style={{ display: 'none' }}
                                    ref={fileInputRef}
                                />
                                <div style={{ marginBottom: '1rem' }}>
                                    <span className="material-icons" style={{ fontSize: '48px', color: '#00d4ff' }}>
                                        file_upload
                                    </span>
                                </div>
                                
                                {file ? (
                                    <div className={styles.fileInfo}>
                                        <span className="material-icons" style={{ verticalAlign: 'middle', marginRight: '8px' }}>
                                            description
                                        </span>
                                        {file.name} ({(file.size / 1024).toFixed(1)} KB)
                                    </div>
                                ) : (
                                    <div>
                                        <p style={{ color: '#fff', fontSize: '18px', marginBottom: '1rem' }}>
                                            Drag and drop your Excel file here
                                        </p>
                                        <p style={{ color: 'rgba(255,255,255,0.6)', marginBottom: '1.5rem' }}>
                                            or
                                        </p>
                                    </div>
                                )}
                                
                                <button 
                                    className={styles.uploadBtn} 
                                    onClick={() => fileInputRef.current.click()}
                                >
                                    {file ? 'Change File' : 'Browse File'}
                                </button>
                            </div>
                        </>
                    ) : (
                        <div className={styles.resultSection}>
                            {result.success ? (
                                <>
                                    <h4>Import Summary</h4>
                                    <div className={styles.statsGrid}>
                                        <div className={`${styles.statCard} ${styles.info}`}>
                                            <div className={styles.statLabel}>Rows Processed</div>
                                            <div className={styles.statValue}>{result.data.totalRows}</div>
                                        </div>
                                        <div className={`${styles.statCard} ${styles.success}`}>
                                            <div className={styles.statLabel}>Successfully Imported</div>
                                            <div className={styles.statValue}>{result.data.imported}</div>
                                        </div>
                                        <div className={`${styles.statCard} ${styles.warning}`}>
                                            <div className={styles.statLabel}>Successfully Updated</div>
                                            <div className={styles.statValue}>{result.data.updated}</div>
                                        </div>
                                        <div className={`${styles.statCard} ${styles.info}`}>
                                            <div className={styles.statLabel}>Total Net Pay Processed</div>
                                            <div className={styles.statValue}>₹{(result.data.totalNetPay || 0).toLocaleString('en-IN')}</div>
                                        </div>
                                        <div className={`${styles.statCard} ${result.data.failed > 0 ? styles.error : styles.success}`}>
                                            <div className={styles.statLabel}>Failed Rows</div>
                                            <div className={styles.statValue}>{result.data.failed}</div>
                                        </div>
                                    </div>

                                    {result.data.errors && result.data.errors.length > 0 && (
                                        <div className={styles.errors}>
                                            <h5>⚠️ Failed Imports ({result.data.errors.length})</h5>
                                            <div className={styles.errorTableWrapper}>
                                                <table className={styles.errorTable}>
                                                    <thead>
                                                        <tr>
                                                            <th>Row</th>
                                                            <th>Emp Code</th>
                                                            <th>Employee Name</th>
                                                            <th>Error Reason</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {result.data.errors.map((err, idx) => (
                                                            <tr key={idx}>
                                                                <td>#{err.row}</td>
                                                                <td>{err.empCode}</td>
                                                                <td>{err.employeeName}</td>
                                                                <td>{err.error}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}
                                </>
                            ) : (
                                <div className={styles.errors} style={{ marginTop: 0 }}>
                                    <span className="material-icons" style={{ fontSize: '48px', color: '#ff6b6b', marginBottom: '1rem', display: 'block', textAlign: 'center' }}>
                                        error_outline
                                    </span>
                                    <h4 style={{ textAlign: 'center', marginBottom: '1rem' }}>Import Failed</h4>
                                    <p style={{ textAlign: 'center', color: '#ffbaba' }}>{result.error}</p>
                                    <div style={{ textAlign: 'center', marginTop: '2rem' }}>
                                        <button className={styles.secondaryBtn} onClick={() => setResult(null)}>
                                            Try Again
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className={styles.footer} style={{display:'flex', gap:'12px', justifyContent:'flex-end', paddingTop:'1rem', borderTop:'1px solid var(--color-hairline)', marginTop:'auto'}}>
                    {result && result.success ? (
                        <StandardSaveBtn onClick={handleClose} label="Done" icon="check" />
                    ) : (
                        <>
                            <StandardCancelBtn onClick={handleClose} disabled={importing} />
                            <StandardSaveBtn 
                                onClick={handleImport} 
                                disabled={!file || importing} 
                                label={importing ? "Importing..." : "Import Now"} 
                                icon={importing ? "sync" : "file_upload"}
                            />
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default PayrollImportModal;
