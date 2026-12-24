// ExcelFallbackTab.jsx
// Excel Fallback tab content for Run Payroll > Step 1 (StageInitiateSync).
// Usage: <ExcelFallbackTab cycleStart="2026-05-21" cycleEnd="2026-06-20"
//                          payPeriod="JUN 2026" onUpload={fn} uploading={bool} disabled={bool} />
//
// Integration notes (this app, not a generic drop-in):
//  • Download goes through the shared `api` axios instance so the Bearer token /
//    httpOnly cookie is attached and the correct backend baseURL is used — the
//    /api/payroll/attendance-template endpoint is @PreAuthorize-gated (ADMIN/HR).
//  • Upload is delegated to the parent's onUpload(file) handler, which posts to
//    /v1/payroll/runs/{runId}/sync/upload and refreshes the run + records + FSM.
//    The parent owns the upload result banner; this tab only surfaces client-side
//    validation (wrong file type).

import { useState, useRef } from "react";
import api from "../../../services/api";
import { formatTime } from '../../../utils/dateTime';

export default function ExcelFallbackTab({
  cycleStart,
  cycleEnd,
  payPeriod,
  onUpload,
  uploading = false,
  disabled = false,
}) {
  const [dragOver, setDragOver]       = useState(false);
  const [file, setFile]               = useState(null);
  const [result, setResult]           = useState(null); // client-side validation only
  const [downloading, setDownloading] = useState(false);
  const [rosterCount, setRosterCount] = useState(null); // headcount of the last downloaded template
  const [excluded, setExcluded] = useState("");          // who is NOT in that template, and why
  // Confirms WHICH file actually made it in — cleared only when a new file is
  // picked, so it survives long enough to answer "did that upload go through".
  const [uploaded, setUploaded]       = useState(null); // { name, size, at }
  const inputRef = useRef();

  // ── Download template ───────────────────────────────────────────────────
  // The sheet is a snapshot of the active roster at download time — exactly one row
  // per currently-active employee, no blank filler rows. X-Roster-Count on the
  // response tells us how many without parsing the workbook.
  const handleDownload = async () => {
    setDownloading(true);
    try {
      const res = await api.get("/payroll/attendance-template", {
        params: { cycleStart, cycleEnd },
        responseType: "blob",
      });
      const count = res.headers?.["x-roster-count"];
      if (count != null) setRosterCount(Number(count));
      const left = res.headers?.["x-roster-excluded"];
      try { setExcluded(left ? decodeURIComponent(String(left).replace(/\+/g, " ")) : ""); }
      catch { setExcluded(""); }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(res.data);
      a.download = `Attendance_Template_${(payPeriod || "cycle").replace(/\s+/g, "_")}.xlsx`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      alert("Template download failed. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  // ── File selection ──────────────────────────────────────────────────────
  const pickFile = (f) => {
    if (!f) return;
    if (!f.name.endsWith(".xlsx")) {
      setResult({ success: false, message: "Only .xlsx files are accepted.", errors: [] });
      return;
    }
    setFile(f);
    setResult(null);
    setUploaded(null);
  };

  const onDrop = (e) => {
    e.preventDefault(); setDragOver(false);
    if (disabled) return;
    pickFile(e.dataTransfer.files[0]);
  };

  // ── Upload (delegated to parent's run-aware handler) ─────────────────────
  // onUpload resolves true/false so a failed upload leaves `file` selected
  // (the admin can see what was attempted and retry) instead of silently
  // reverting to the empty dropzone either way.
  const handleUpload = async () => {
    if (!file || !onUpload) return;
    setResult(null);
    const ok = await onUpload(file);
    if (ok) {
      setUploaded({ name: file.name, size: file.size, at: new Date() });
      setFile(null);
    }
  };

  return (
    <div style={{ ...styles.wrapper, ...(disabled ? styles.disabled : {}) }}>

      {/* ── Instruction line ── */}
      <p style={styles.instruction}>
        Upload an Excel file with per-employee day-wise attendance.
        Use the template to ensure correct column format.
      </p>

      {/* ── Download Template button ── */}
      <button
        style={{ ...styles.btn, ...(downloading ? styles.btnDisabled : {}) }}
        onClick={handleDownload}
        disabled={downloading}
      >
        {downloading ? (
          <>
            <Spinner /> Generating…
          </>
        ) : (
          <>
            <DownloadIcon />
            Download Template
          </>
        )}
      </button>

      {/* ── Helper chips ── */}
      <div style={styles.chipsRow}>
        {[
          "Emp Code",
          "day-wise P/A/HL/HP/LOP/WO/PH",
          "auto-calculated summary",
          rosterCount != null
            ? `${rosterCount} active employee${rosterCount === 1 ? "" : "s"} pre-filled`
            : "active employees pre-filled",
        ].map(c => (
          <span key={c} style={styles.chip}>{c}</span>
        ))}
      </div>

      {excluded && (
        <div role="note" data-testid="roster-excluded"
          style={{ fontSize: "0.8rem", color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a",
                   borderRadius: 8, padding: "8px 12px", margin: "8px 0", lineHeight: 1.5 }}>
          <strong>Not in this template:</strong> {excluded}
        </div>
      )}

      {/* ── Drop zone ── */}
      <div
        style={{ ...styles.dropzone, ...(dragOver ? styles.dropzoneActive : {}), ...((file || uploaded) ? styles.dropzoneFilled : {}) }}
        onDragOver={e => { e.preventDefault(); if (!disabled) setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => { if (!disabled) inputRef.current.click(); }}
      >
        <input
          ref={inputRef} type="file" accept=".xlsx" hidden
          onChange={e => pickFile(e.target.files[0])}
        />
        {file ? (
          <>
            <FileIcon />
            <span style={styles.fileName}>{file.name}</span>
            <span style={styles.fileSize}>{(file.size/1024).toFixed(1)} KB — ready to upload</span>
          </>
        ) : uploaded ? (
          <>
            <FileIcon />
            <span style={{ ...styles.fileName, color: '#166534' }}>✓ Uploaded: {uploaded.name}</span>
            <span style={styles.fileSize}>
              {(uploaded.size/1024).toFixed(1)} KB — imported at{' '}
              {formatTime(uploaded.at, { hour: '2-digit', minute: '2-digit' })}
            </span>
            <span style={{ ...styles.dropSub, marginTop: 6 }}>Click to upload a different file</span>
          </>
        ) : (
          <>
            <FolderIcon />
            <span style={styles.dropText}>Drop .xlsx file here or click to browse</span>
            <span style={styles.dropSub}>
              Day-wise grid · mark P · A · HL · HP · LOP · WO · PH per day · summary auto-calculated
            </span>
          </>
        )}
      </div>

      {/* ── Upload button ── */}
      {file && (
        <button
          style={{ ...styles.uploadBtn, ...(uploading ? styles.btnDisabled : {}) }}
          onClick={handleUpload}
          disabled={uploading}
        >
          {uploading ? <><Spinner /> Importing…</> : "↑ Import Attendance"}
        </button>
      )}

      {/* ── Result banner (client-side validation only) ── */}
      {result && (
        <div style={{ ...styles.banner, ...(result.success ? styles.bannerOk : styles.bannerErr) }}>
          <span style={styles.bannerIcon}>{result.success ? "✓" : "✕"}</span>
          <span>{result.message}</span>
          {result.errors?.length > 0 && (
            <ul style={styles.errList}>
              {result.errors.map((e, i) => <li key={i}>{e}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// ── tiny inline icons (no external dep) ──────────────────────────────────────
const DownloadIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
       stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
       style={{ marginRight: 6, verticalAlign: "middle" }}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
    <polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
  </svg>
);

const FolderIcon = () => (
  <svg width="40" height="40" viewBox="0 0 24 24" fill="#f0a500" stroke="#c88800"
       strokeWidth="1.2" style={{ marginBottom: 8 }}>
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
  </svg>
);

const FileIcon = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="#1A6B3C" stroke="#166534"
       strokeWidth="1.4" style={{ marginBottom: 6 }}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
    <polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/>
    <line x1="8" y1="17" x2="12" y2="17"/>
  </svg>
);

const Spinner = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
       stroke="currentColor" strokeWidth="2.5"
       style={{ marginRight: 6, animation: "spin 0.8s linear infinite", verticalAlign: "middle" }}>
    <style>{"@keyframes spin{to{transform:rotate(360deg)}}"}</style>
    <circle cx="12" cy="12" r="10" strokeOpacity="0.25"/>
    <path d="M12 2a10 10 0 0 1 10 10"/>
  </svg>
);

// ── styles ───────────────────────────────────────────────────────────────────
const styles = {
  wrapper: { padding: "0 2px" },
  disabled: { opacity: 0.6, pointerEvents: "none" },

  instruction: {
    fontSize: 13, color: "#4B5563", marginBottom: 16, marginTop: 0
  },

  btn: {
    display: "inline-flex", alignItems: "center",
    padding: "8px 18px", borderRadius: 6,
    background: "#1A3557", color: "#fff",
    border: "none", cursor: "pointer",
    fontSize: 13, fontWeight: 600,
    boxShadow: "0 1px 3px rgba(0,0,0,.18)",
    transition: "background .15s",
    marginBottom: 12,
  },
  btnDisabled: { background: "#7A9BBF", cursor: "not-allowed" },

  chipsRow: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 },
  chip: {
    fontSize: 11, padding: "2px 9px", borderRadius: 99,
    background: "#EAF1FB", color: "#1A3557",
    border: "1px solid #C5D8EF", fontFamily: "monospace",
  },

  dropzone: {
    border: "2px dashed #C5CDD8", borderRadius: 10,
    padding: "36px 20px", textAlign: "center",
    background: "#FAFBFC", cursor: "pointer",
    display: "flex", flexDirection: "column", alignItems: "center",
    transition: "border-color .15s, background .15s",
    marginBottom: 14,
  },
  dropzoneActive: { borderColor: "#1A3557", background: "#EAF1FB" },
  dropzoneFilled: { borderColor: "#1A6B3C", background: "#F0FBF4" },

  dropText: { fontSize: 14, fontWeight: 600, color: "#374151", marginBottom: 4 },
  dropSub:  { fontSize: 11, color: "#9CA3AF", fontFamily: "monospace" },
  fileName: { fontSize: 13, fontWeight: 700, color: "#1A6B3C", marginBottom: 2 },
  fileSize: { fontSize: 11, color: "#6B7280" },

  uploadBtn: {
    display: "inline-flex", alignItems: "center",
    padding: "8px 22px", borderRadius: 6,
    background: "#1A6B3C", color: "#fff",
    border: "none", cursor: "pointer",
    fontSize: 13, fontWeight: 600,
    boxShadow: "0 1px 3px rgba(0,0,0,.15)",
    marginBottom: 14,
  },

  banner: {
    borderRadius: 8, padding: "12px 16px",
    fontSize: 13, display: "flex", flexDirection: "column", gap: 4,
  },
  bannerOk:  { background: "#ECFDF5", color: "#065F46", border: "1px solid #6EE7B7" },
  bannerErr: { background: "#FEF2F2", color: "#991B1B", border: "1px solid #FECACA" },
  bannerIcon: { fontWeight: 800, fontSize: 15 },
  errList:  { margin: "6px 0 0 16px", padding: 0, fontSize: 12, lineHeight: 1.7 },
};
