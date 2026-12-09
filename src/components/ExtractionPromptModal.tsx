import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { EXTRACTION_PROMPT } from '../data/extractionPrompt';
import { ModalDialog } from './ModalDialog';

export interface ExtractionPromptModalProps {
  open: boolean;
  onClose: () => void;
}

export function ExtractionPromptModal({ open, onClose }: ExtractionPromptModalProps) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      setCopyFailed(false);
    }
  }, [open]);

  async function handleCopy() {
    setCopyFailed(false);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(EXTRACTION_PROMPT);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = EXTRACTION_PROMPT;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (!ok) throw new Error('Copy command rejected');
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopyFailed(true);
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Extraction Prompt"
      description="Copy this prompt alongside a DU B-Unit coaching PDF into an LLM to generate a valid Exam JSON."
      maxWidthClass="max-w-2xl"
      footer={
        <>
          {copyFailed && (
            <span className="mr-auto text-xs font-medium text-rose-600">
              Clipboard access blocked — select the text above and copy manually.
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                Copy Prompt
              </>
            )}
          </button>
        </>
      }
    >
      <pre className="whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-800 font-mono select-all">
        {EXTRACTION_PROMPT}
      </pre>
    </ModalDialog>
  );
}
