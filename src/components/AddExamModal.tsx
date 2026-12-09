import { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, Upload, X } from 'lucide-react';
import { parseExamJson } from '../domain/parser';
import type { Exam, ValidationIssue } from '../domain/types';
import { ModalDialog } from './ModalDialog';

export interface AddExamModalProps {
  open: boolean;
  onClose: () => void;
  onImportExam: (exam: Exam) => Promise<void> | void;
}

export function AddExamModal({ open, onClose, onImportExam }: AddExamModalProps) {
  const [loaderMode, setLoaderMode] = useState<'file' | 'paste'>('file');
  const [rawJson, setRawJson] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [validationIssues, setValidationIssues] = useState<ValidationIssue[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pasteTextareaId = useId();

  useEffect(() => {
    if (!open) {
      setLoaderMode('file');
      setRawJson('');
      setIsDragging(false);
      setIsSaving(false);
      setValidationIssues([]);
    }
  }, [open]);

  async function importValidExam(exam: Exam) {
    setIsSaving(true);
    setValidationIssues([]);
    try {
      await onImportExam(exam);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleParseRawJson() {
    const result = parseExamJson(rawJson);
    if (result.ok) {
      await importValidExam(result.exam);
    } else {
      setValidationIssues(result.issues);
    }
  }

  async function handleFile(file: File | null | undefined) {
    if (!file) return;
    setValidationIssues([]);
    try {
      const text = await file.text();
      const result = parseExamJson(text);
      if (result.ok) {
        await importValidExam(result.exam);
      } else {
        setValidationIssues(result.issues);
      }
    } catch (error) {
      setValidationIssues([
        {
          path: 'file',
          message:
            error instanceof Error
              ? `Could not read file: ${error.message}`
              : 'Could not read the selected file.',
        },
      ]);
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Add Exam"
      description="Import a coaching Exam via .json file upload or raw JSON paste. Valid Exams are saved to your library."
      maxWidthClass="max-w-xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Cancel
          </button>
          {loaderMode === 'paste' && (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleParseRawJson()}
              className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              {isSaving ? 'Saving…' : 'Save & Preview'}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {/* Validation Error Alert */}
        {validationIssues.length > 0 && (
          <section
            role="alert"
            aria-label="Exam validation errors"
            className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-rose-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 h-5 w-5 shrink-0 text-rose-600"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-sm font-semibold text-rose-900">
                    Could not load Exam ({validationIssues.length}{' '}
                    {validationIssues.length === 1 ? 'issue' : 'issues'})
                  </h3>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-rose-800">
                    {validationIssues.map((issue, idx) => (
                      <li key={`${issue.path}-${idx}`}>
                        <span className="font-mono text-xs font-medium text-rose-900">
                          {issue.path}
                        </span>
                        {': '}
                        {issue.message}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setValidationIssues([])}
                aria-label="Dismiss validation errors"
                className="rounded-md p-1 text-rose-600 hover:bg-rose-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </section>
        )}

        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Custom Exam input mode"
          className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={loaderMode === 'file'}
            onClick={() => setLoaderMode('file')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              loaderMode === 'file'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Upload File
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={loaderMode === 'paste'}
            onClick={() => setLoaderMode('paste')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              loaderMode === 'paste'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Paste JSON
          </button>
        </div>

        {loaderMode === 'file' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              void handleFile(file);
            }}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/50'
                : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
            }`}
          >
            <Upload className="h-7 w-7 text-slate-400" aria-hidden="true" />
            <p className="mt-2.5 text-sm font-medium text-slate-800">
              Drop a{' '}
              <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-xs">
                .json
              </code>{' '}
              Exam file here
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Or browse your device to select an Exam file
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              aria-label="Choose Exam JSON file"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                void handleFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={isSaving}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              {isSaving ? 'Saving…' : 'Choose JSON File'}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <label htmlFor={pasteTextareaId} className="sr-only">
              Paste Exam JSON
            </label>
            <textarea
              id={pasteTextareaId}
              rows={8}
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              placeholder='{"examTitle": "...", "durationMinutes": 45, "negativeMark": 0.25, "questions": [...]}'
              className="w-full rounded-lg border border-slate-300 bg-slate-50/60 p-3 font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
            <p className="text-xs text-slate-500">
              Markdown code fences (<code>```json</code>) are stripped automatically.
            </p>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
