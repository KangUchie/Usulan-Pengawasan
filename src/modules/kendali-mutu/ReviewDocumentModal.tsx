import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import {
  KmAssignmentDocument,
  KmReviewPayload,
  KmReviewStatus,
} from '../../types';
import { KM_REVIEW_STATUS_LABELS, KM_STAGE_LABELS } from './kmSeeds';
import { KmStatusBadge } from './KmStatusBadge';

interface ReviewDocumentModalProps {
  open: boolean;
  onClose: () => void;
  document: KmAssignmentDocument | null;
  assignmentLabel: string;
  onSubmit: (payload: KmReviewPayload) => void;
}

const REVIEW_OPTIONS: {
  value: KmReviewStatus;
  desc: string;
  icon: React.FC<{ className?: string }>;
  activeClass: string;
}[] = [
  {
    value: 'DISETUJUI',
    desc: 'Sesuai standar kendali mutu, siap disetujui/difinalkan.',
    icon: CheckCircle2,
    activeClass:
      'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
  },
  {
    value: 'PERLU_PERBAIKAN',
    desc: 'Ada kekurangan minor yang perlu dilengkapi tim.',
    icon: AlertCircle,
    activeClass:
      'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
  },
  {
    value: 'TIDAK_SESUAI',
    desc: 'Tidak memenuhi kriteria; wajib unggah ulang revisi.',
    icon: XCircle,
    activeClass:
      'border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200',
  },
  {
    value: 'REVIEW_ULANG',
    desc: 'Perlu verifikasi atau reviu lanjutan dari pejabat terkait.',
    icon: RefreshCw,
    activeClass:
      'border-violet-500 bg-violet-50 text-violet-800 dark:bg-violet-950/40 dark:text-violet-200',
  },
];

export const ReviewDocumentModal: React.FC<ReviewDocumentModalProps> = ({
  open,
  onClose,
  document,
  assignmentLabel,
  onSubmit,
}) => {
  const [status, setStatus] = useState<KmReviewStatus>('DISETUJUI');
  const [notes, setNotes] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !document) return;
    setStatus('DISETUJUI');
    setNotes('');
    setRecommendation('');
    setError('');
  }, [open, document]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !document) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!notes.trim()) {
      setError('Catatan hasil reviu wajib diisi.');
      return;
    }
    onSubmit({
      assignmentId: document.assignmentId,
      requirementId: document.requirementId,
      status,
      notes: notes.trim(),
      recommendation: recommendation.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="km-review-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-outline bg-surface shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-start justify-between gap-3 border-b border-outline px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-on-surface-variant">
              <span className="font-mono font-semibold text-primary">
                {document.requirementCode}
              </span>
              <span>•</span>
              <span>Tahap {KM_STAGE_LABELS[document.stage]}</span>
              <span>•</span>
              <span className="tabular-nums font-medium">V{document.currentVersion}</span>
            </div>
            <h2 id="km-review-title" className="mt-1 text-base font-bold text-on-surface">
              Lembar Kendali Reviu Dokumen
            </h2>
            <p className="text-xs text-on-surface-variant truncate">{assignmentLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-outline bg-surface-container/60 px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-on-surface truncate">
                {document.requirementName}
              </div>
              <div className="text-xs text-on-surface-variant truncate">
                Berkas: {document.currentFileName || '-'}
              </div>
            </div>
            <KmStatusBadge status={document.status} compact />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-2">
              Keputusan Reviu <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {REVIEW_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = status === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatus(opt.value)}
                    className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors ${
                      active
                        ? opt.activeClass
                        : 'border-outline bg-background text-on-surface hover:bg-surface-container/60'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">
                        {KM_REVIEW_STATUS_LABELS[opt.value]}
                      </div>
                      <div className="mt-0.5 text-[11px] opacity-85 leading-snug">
                        {opt.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Catatan Reviu <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Tuliskan hasil pemeriksaan kelengkapan, kesesuaian format, dan substansi dokumen..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Rekomendasi / Arahan Tindak Lanjut (Opsional)
            </label>
            <textarea
              rows={2}
              value={recommendation}
              onChange={(e) => setRecommendation(e.target.value)}
              placeholder="Saran konkret perbaikan atau referensi peraturan terkait..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-outline pt-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-outline bg-surface px-4 py-2 text-xs font-medium text-on-surface hover:bg-surface-container whitespace-nowrap transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:opacity-90 whitespace-nowrap transition-opacity"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Simpan Hasil Reviu</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
