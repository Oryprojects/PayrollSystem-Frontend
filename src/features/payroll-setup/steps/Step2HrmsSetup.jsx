import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { PlugZap, CheckCircle2, XCircle, Loader2, FileSpreadsheet, UploadCloud, X } from 'lucide-react';
import { hrmsSchema } from '../schemas/schemas';
import { useConnectionTest } from '../hooks/useConnectionTest';
import { setPendingExcelFile, clearPendingExcelFile } from '../api/excelFileStore';
import { useWizard } from '../state/WizardContext';
import FormField, { inputClass } from '../components/FormField';
import WizardFooter from '../components/WizardFooter';

const fmtSize = (bytes) => {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * Step 2 — HRMS Integration Setup. Two connection methods:
 *  • HRMS API   — API key + a successful Connection Test gates proceeding.
 *  • Excel Upload (fallback) — no key needed; the attendance file is uploaded
 *    in the Data Sync step. The proceed-gate (wizardReducer.canProceed case 2)
 *    bypasses the connection test when this is chosen.
 */
export default function Step2HrmsSetup() {
  const { state, setData, logActivity } = useWizard();
  const saved = state.data.hrms || {};
  const test = useConnectionTest();

  // 'api' (default) | 'excel'
  const [method, setMethod] = useState(saved.useExcelFallback ? 'excel' : 'api');
  // Uploaded attendance file (Excel fallback). File objects can't be persisted,
  // so we keep name/size in wizard data for display + resume.
  const [excelFile, setExcelFile] = useState(
    saved.excelFileName ? { name: saved.excelFileName, size: saved.excelFileSize } : null,
  );
  const [dragOver, setDragOver] = useState(false);

  const { register, handleSubmit, watch, formState: { errors } } = useForm({
    resolver: zodResolver(hrmsSchema),
    mode: 'onChange',
    defaultValues: {
      apiUrl: saved.apiUrl || '',
      apiKey: saved.apiKey || '',
      sourceLabel: saved.sourceLabel || '',
    },
  });

  const values = watch();

  // Keep wizard data in sync as the user types / switches method so the
  // proceed-gate compares the *current* key/url against what was last tested
  // (editing invalidates success), and knows whether Excel fallback is active.
  useEffect(() => {
    setData('hrms', {
      apiUrl: values.apiUrl,
      apiKey: values.apiKey,
      sourceLabel: values.sourceLabel,
      useExcelFallback: method === 'excel',
      excelFileName: excelFile?.name || null,
      excelFileSize: excelFile?.size || null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values.apiUrl, values.apiKey, values.sourceLabel, method, excelFile]);

  const runTest = handleSubmit(
    (form) => {
      test.mutate(
        { apiUrl: form.apiUrl, apiKey: form.apiKey },
        {
          onSuccess: (res) => {
            setData('hrms', {
              ...form, useExcelFallback: false, connectionOk: true, testedKey: form.apiKey, testedUrl: form.apiUrl,
              serverVersion: res.serverVersion, latencyMs: res.latencyMs,
            });
            logActivity('HRMS connection test succeeded');
            toast.success('Connection successful', { description: `Server ${res.serverVersion} · ${res.latencyMs}ms` });
          },
          onError: (err) => {
            setData('hrms', { ...form, connectionOk: false });
            toast.error('Connection failed', { description: err.message });
          },
        },
      );
    },
    (invalidErrors) => {
      const firstErr = Object.values(invalidErrors)[0]?.message || 'Please enter valid connection details.';
      toast.error('Validation failed', { description: firstErr });
    }
  );

  const tested = saved.connectionOk && saved.testedKey === values.apiKey && saved.testedUrl === values.apiUrl;

  const tabBase = 'inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-semibold transition';
  const tabActive = 'bg-white text-indigo-700 shadow-sm';
  const tabIdle = 'text-slate-500 hover:text-slate-700';

  return (
    <div>
      <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
        <PlugZap size={20} className="text-indigo-600" /> Connect your HRMS
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Connect via your HRMS API, or fall back to an Excel upload if you don&apos;t have API access.
      </p>

      {/* Connection method toggle */}
      <div className="mt-5 inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
        <button
          type="button" onClick={() => setMethod('api')}
          className={`${tabBase} ${method === 'api' ? tabActive : tabIdle}`}
          aria-pressed={method === 'api'}
        >
          <PlugZap size={14} /> HRMS API
        </button>
        <button
          type="button" onClick={() => setMethod('excel')}
          className={`${tabBase} ${method === 'excel' ? tabActive : tabIdle}`}
          aria-pressed={method === 'excel'}
        >
          <FileSpreadsheet size={14} /> Excel Upload
        </button>
      </div>

      {/* ── HRMS API method ──────────────────────────────────────────────── */}
      {method === 'api' && (
        <div className="mt-6 grid max-w-2xl grid-cols-1 gap-4">
          <FormField label="API URL / Endpoint" htmlFor="apiUrl" required error={errors.apiUrl?.message}
            help="e.g. https://hrms.oryfolks.com/api">
            <input id="apiUrl" type="url" placeholder="https://…" className={inputClass} {...register('apiUrl')} />
          </FormField>

          <FormField label="API Key" htmlFor="apiKey" required error={errors.apiKey?.message}
            help="Sent as X-API-Key to your HRMS. The connection test calls the real endpoint.">
            <input id="apiKey" type="password" placeholder="••••••••" className={inputClass} {...register('apiKey')} />
          </FormField>

          <FormField label="Source label" htmlFor="sourceLabel" error={errors.sourceLabel?.message}
            help="Optional friendly name for this connection.">
            <input id="sourceLabel" type="text" placeholder="Primary HRMS" className={inputClass} {...register('sourceLabel')} />
          </FormField>

          <div className="flex items-center gap-3">
            <button
              type="button" onClick={runTest} disabled={test.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {test.isPending ? <Loader2 size={15} className="animate-spin" /> : <PlugZap size={15} />}
              {test.isPending ? 'Testing…' : 'Test Connection'}
            </button>
            {tested && (
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600">
                <CheckCircle2 size={16} /> Connected
              </span>
            )}
          </div>

          {tested && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
              <CheckCircle2 size={16} className="mt-0.5" />
              <div>
                Connection verified — server <strong>{saved.serverVersion}</strong>, latency {saved.latencyMs}ms.
                You can continue to data sync.
              </div>
            </div>
          )}
          {test.isError && !tested && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <XCircle size={16} className="mt-0.5" />
              <div>{test.error?.message || 'Connection failed.'} Check the URL and key, then retry.</div>
            </div>
          )}

          <button
            type="button" onClick={() => setMethod('excel')}
            className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-xs text-slate-500 hover:border-indigo-200 hover:bg-indigo-50/40"
          >
            <FileSpreadsheet size={15} className="mt-0.5 shrink-0" />
            <span>No HRMS access? <strong className="text-indigo-600">Switch to Excel upload</strong> — process payroll from an attendance spreadsheet instead.</span>
          </button>
        </div>
      )}

      {/* ── Excel upload fallback method ─────────────────────────────────── */}
      {method === 'excel' && (
        <div className="mt-6 grid max-w-2xl grid-cols-1 gap-4">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <FileSpreadsheet size={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Excel upload fallback selected</p>
              <p className="mt-1 text-emerald-700">
                No HRMS connection required. Upload your attendance spreadsheet below — columns are
                auto-mapped in Data Mapping. Use the standard template.
              </p>
            </div>
          </div>

          {/* Upload control */}
          {!excelFile ? (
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
                  setExcelFile({ name: f.name, size: f.size });
                }
              }}
              className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition ${dragOver ? 'border-indigo-400 bg-indigo-50' : 'border-slate-300 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50/40'}`}
            >
              <input
                type="file" accept=".xlsx,.xls,.csv" className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    if (f.size === 0) {
                      toast.error('Invalid file', { description: 'The uploaded file is empty.' });
                      return;
                    }
                    setPendingExcelFile(f);
                    setExcelFile({ name: f.name, size: f.size });
                  }
                }}
              />
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-indigo-600">
                <UploadCloud size={22} />
              </span>
              <span className="text-sm font-semibold text-slate-700">Click to upload or drag your attendance file here</span>
              <span className="text-xs text-slate-500">.xlsx, .xls or .csv · use the standard attendance template</span>
            </label>
          ) : (
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-white p-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600">
                <FileSpreadsheet size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-800">{excelFile.name}</p>
                <p className="text-xs text-slate-500">{fmtSize(excelFile.size)} · uploaded</p>
              </div>
              <button
                type="button" onClick={() => { clearPendingExcelFile(); setExcelFile(null); }}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                aria-label="Remove file"
              >
                <X size={16} />
              </button>
            </div>
          )}

          <FormField label="Source label" htmlFor="sourceLabelExcel" error={errors.sourceLabel?.message}
            help="Optional friendly name, e.g. 'June Excel upload'.">
            <input id="sourceLabelExcel" type="text" placeholder="Excel upload" className={inputClass} {...register('sourceLabel')} />
          </FormField>

          {excelFile && (
            <div className="flex items-center gap-1.5 text-sm font-medium text-emerald-600">
              <CheckCircle2 size={16} /> File ready — continue to Data Sync to process it.
            </div>
          )}

          <button
            type="button" onClick={() => setMethod('api')}
            className="self-start text-xs font-medium text-indigo-600 hover:underline"
          >
            ← Have an API key? Use the HRMS API instead
          </button>
        </div>
      )}

      <WizardFooter nextLabel="Next: Data Sync" />
    </div>
  );
}
