import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  RefreshCw, Loader2, RotateCcw, Users, FileStack, AlertTriangle, ChevronRight, CalendarDays,
  UploadCloud, FileSpreadsheet, X,
} from 'lucide-react';
import { useSync } from '../hooks/useSync';
import { setPendingExcelFile, clearPendingExcelFile } from '../api/excelFileStore';
import { useWizard } from '../state/WizardContext';
import WizardFooter from '../components/WizardFooter';
import ProgressBar from '../components/ProgressBar';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import SmartDefaultBadge from '../components/smart/SmartDefaultBadge';
import AnomalyDrawer from '../components/smart/AnomalyDrawer';

const COUNT_LABELS = { P: 'Present', A: 'Absent', HD: 'Half-day', WO: 'Week-off', H: 'Holiday', LWP: 'LWP' };

const fmtSize = (bytes) => {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export default function Step3Sync() {
  const { state, setData, setStatus, logActivity } = useWizard();
  const sync = useSync();
  const [anomaly, setAnomaly] = useState(null);

  // Excel-upload fallback (chosen in Step 2). The file is usually uploaded there
  // (persisted as name/size in wizard data); allow uploading here too as a fallback.
  const isExcel = !!state.data.hrms?.useExcelFallback;
  const [file, setFile] = useState(() => {
    const name = state.data.hrms?.excelFileName;
    return name ? { name, size: state.data.hrms?.excelFileSize } : null;
  });
  const [dragOver, setDragOver] = useState(false);

  const savedSync = state.data.sync;

  // Persist sync outcome into wizard state so the gate + resume work.
  useEffect(() => {
    if (sync.status === 'complete' && sync.summary) {
      setData('sync', { jobId: sync.jobId, status: 'complete', summary: sync.summary });
      setStatus(3, 'complete');
      logActivity(`Attendance synced — ${sync.summary.employees} employees`);
    } else if (sync.status === 'error') {
      setData('sync', { status: 'error' });
      setStatus(3, 'error');
      toast.error('Sync failed', { description: 'Check the connection and retry.' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync.status, sync.summary]);

  const summary = sync.summary || savedSync?.summary;
  const isComplete = (sync.status || savedSync?.status) === 'complete';
  const isBusy = sync.isStarting || sync.isSyncing;

  return (
    <div>
      <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
        {isExcel
          ? <><FileSpreadsheet size={20} className="text-indigo-600" /> Upload attendance</>
          : <><RefreshCw size={20} className="text-indigo-600" /> Synchronize attendance</>}
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        {isExcel
          ? 'Process the attendance spreadsheet for the locked cycle window. Columns are auto-mapped in the next step.'
          : 'Fetch attendance for the locked cycle window. You can retry if a fetch fails.'}
      </p>

      {/* Period */}
      <div className="mt-5 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <CalendarDays size={16} className="text-indigo-600" />
        <span className="text-sm font-medium text-slate-700">Cycle window:</span>
        <span className="text-sm text-slate-600">21 May 2026 → 20 Jun 2026</span>
        <SmartDefaultBadge why="Cycle is derived from the locked attendance window (21st of the previous month to the 20th of the current month)." />
      </div>

      {/* Controls / progress */}
      {!isComplete && (
        <div className="mt-5 rounded-xl border border-slate-200 p-5">
          {!isBusy && sync.status !== 'error' && !isExcel && (
            <button
              type="button"
              onClick={() => { sync.start({ from: '2026-05-21', to: '2026-06-20', source: 'HRMS_API' }); logActivity('Started attendance sync'); }}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <RefreshCw size={15} /> Start Sync
            </button>
          )}

          {/* Excel fallback — show the uploaded file (from Step 2) or let the user upload here */}
          {!isBusy && !sync.isError && isExcel && (
            !file ? (
              <label
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) {
                    if (f.size === 0) {
                      toast.error('Invalid file', { description: 'The uploaded file is empty.' });
                      return;
                    }
                    setPendingExcelFile(f);
                    setFile({ name: f.name, size: f.size });
                  }
                }}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition ${dragOver ? 'border-indigo-400 bg-indigo-50' : 'border-slate-300 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50/40'}`}
              >
                <input type="file" accept=".xlsx,.xls,.csv" className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      if (f.size === 0) {
                        toast.error('Invalid file', { description: 'The uploaded file is empty.' });
                        return;
                      }
                      setPendingExcelFile(f);
                      setFile({ name: f.name, size: f.size });
                    }
                  }} />
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-indigo-600">
                  <UploadCloud size={22} />
                </span>
                <span className="text-sm font-semibold text-slate-700">Click to upload or drag your attendance file here</span>
                <span className="text-xs text-slate-500">.xlsx, .xls or .csv · use the standard attendance template</span>
              </label>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600">
                    <FileSpreadsheet size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-800">{file.name}</p>
                    <p className="text-xs text-slate-500">{fmtSize(file.size)} · ready to process</p>
                  </div>
                  <button type="button" onClick={() => { clearPendingExcelFile(); setFile(null); }}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Remove file">
                    <X size={16} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => { sync.start({ from: '2026-05-21', to: '2026-06-20', source: 'EXCEL', fileName: file.name }); logActivity(`Processing attendance file — ${file.name}`); }}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <UploadCloud size={15} /> Process attendance file
                </button>
              </div>
            )
          )}
 
          {isBusy && (
            <div>
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 font-medium text-slate-700">
                  <Loader2 size={15} className="animate-spin text-indigo-600" /> Fetching attendance…
                </span>
                <span className="tabular-nums text-slate-500">{sync.fetched}/{sync.total} employees</span>
              </div>
              <ProgressBar value={sync.progress} />
            </div>
          )}
 
          {sync.isError && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3">
              <span className="flex items-center gap-2 text-sm font-medium text-rose-700">
                <AlertTriangle size={16} /> {sync.errorMessage || 'Sync failed before completing.'}
              </span>
              <button
                type="button" onClick={() => sync.retry()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-rose-700"
              >
                <RotateCcw size={14} /> Retry
              </button>
            </div>
          )}
        </div>
      )}

      {/* Summary */}
      {isComplete && summary && (
        <div className="mt-5 space-y-4">
          <div className="flex items-center gap-2">
            <StatusBadge status="complete">Synced</StatusBadge>
            <span className="text-sm text-slate-500">
              {summary.dateRange.from} → {summary.dateRange.to}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard icon={Users} tone="indigo" label="Employees" value={summary.employees} />
            <StatCard icon={FileStack} tone="slate" label="Records" value={summary.records} />
            <StatCard icon={RefreshCw} tone="green" label="Present" value={summary.counts.P} />
            <StatCard icon={AlertTriangle} tone="amber" label="Anomalies" value={summary.anomalies.length} />
          </div>

          {/* Status counts */}
          <div className="flex flex-wrap gap-2">
            {Object.entries(summary.counts).map(([k, v]) => (
              <span key={k} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600">
                <strong className="text-slate-900">{v}</strong> {COUNT_LABELS[k] || k}
              </span>
            ))}
          </div>

          {/* Anomalies */}
          {summary.anomalies.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
              <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-amber-800">
                <AlertTriangle size={15} /> {summary.anomalies.length} issues to review (non-blocking)
              </p>
              <ul className="divide-y divide-amber-100">
                {summary.anomalies.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button" onClick={() => setAnomaly(a)}
                      className="flex w-full items-center justify-between gap-2 py-2 text-left text-sm text-slate-700 hover:text-indigo-700"
                    >
                      <span className="flex items-center gap-2">
                        <StatusBadge status={a.severity} />
                        {a.label}
                      </span>
                      <ChevronRight size={15} className="text-slate-400" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <AnomalyDrawer anomaly={anomaly} open={!!anomaly} onClose={() => setAnomaly(null)} />

      <WizardFooter nextLabel="Next: Data Mapping" />
    </div>
  );
}
