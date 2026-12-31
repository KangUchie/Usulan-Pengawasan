import React, { useEffect } from 'react';
import {
  ClipboardList,
  Download,
  FileText,
  History,
  X,
} from 'lucide-react';
import { KmAssignmentDocument } from '../../types';
import {
  formatFileSize,
  formatKmDateTime,
  KM_REVIEW_STATUS_LABELS,
} from './kmSeeds';
import { getKmSessionFile, triggerKmFileDownload } from './fileSessionCache';

interface VersionHistoryModalProps {
  open: boolean;
  onClose: () => void;
  document: KmAssignmentDocument | null;
  assignmentLabel: string;
  onNotify?: (msg: string) => void;
}

export const VersionHistoryModal: React.FC<VersionHistoryModalProps> = ({
  open,
  onClose,
  document,
  assignmentLabel,
  onNotify,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !document) return null;

  const handleDownloadVersion = (versionNumber: number) => {
    const ok = triggerKmFileDownload(
      document.assignmentId,
      document.requirementId,
      versionNumber
    );
    if (!ok && onNotify) {
      onNotify('Berkas fisik tidak tersimpan di sesi browser ini; hanya metadata riwayat yang tersedia.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="km-history-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-outline bg-surface shadow-xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-start justify-between gap-3 border-b border-outline px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-on-surface-variant">
              <History className="w-3.5 h-3.5 text-primary" />
              <span className="font-mono font-semibold text-primary">
                {document.requirementCode}
              </span>
              <span>•</span>
              <span className="truncate">{assignmentLabel}</span>
            </div>
            <h2 id="km-history-title" className="mt-1 text-base font-bold text-on-surface">
              Riwayat Versi & Jejak Reviu
            </h2>
            <p className="text-xs text-on-surface-variant truncate">
              {document.requirementName}
            </p>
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

        <div className="overflow-y-auto px-5 py-4 space-y-5">
          <section>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant mb-2.5">
              <FileText className="w-3.5 h-3.5" />
              <span>Riwayat Unggahan ({document.versions.length})</span>
            </div>
            {document.versions.length === 0 ? (
              <div className="rounded-lg border border-outline bg-surface-container/40 px-4 py-5 text-center text-xs text-on-surface-variant">
                Belum ada versi dokumen yang diunggah.
              </div>
            ) : (
              <div className="divide-y divide-outline rounded-lg border border-outline overflow-hidden">
                {document.versions.map((ver) => {
                  const hasFile = Boolean(
                    getKmSessionFile(
                      document.assignmentId,
                      document.requirementId,
                      ver.versionNumber
                    )
                  );
                  return (
                    <div
                      key={ver.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-3 bg-surface"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[11px] font-bold text-primary tabular-nums">
                            {ver.versionLabel}
                          </span>
                          <span className="text-sm font-medium text-on-surface truncate">
                            {ver.fileName}
                          </span>
                          <span className="text-[11px] text-on-surface-variant tabular-nums">
                            ({formatFileSize(ver.fileSizeBytes)})
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-on-surface-variant">
                          {ver.changeNotes}
                        </p>
                        <div className="mt-1 text-[11px] text-on-surface-variant">
                          {ver.uploadedBy} ({ver.uploadedByRole}) •{' '}
                          <span className="tabular-nums">{formatKmDateTime(ver.uploadedAt)}</span>
                        </div>
                      </div>
                      {hasFile && (
                        <button
                          type="button"
                          onClick={() => handleDownloadVersion(ver.versionNumber)}
                          className="inline-flex items-center gap-1 rounded-lg border border-outline px-2.5 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container whitespace-nowrap shrink-0 self-start sm:self-center"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Unduh</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant mb-2.5">
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Jejak Lembar Reviu ({document.reviews.length})</span>
            </div>
            {document.reviews.length === 0 ? (
              <div className="rounded-lg border border-outline bg-surface-container/40 px-4 py-5 text-center text-xs text-on-surface-variant">
                Belum ada catatan reviu untuk dokumen ini.
              </div>
            ) : (
              <div className="divide-y divide-outline rounded-lg border border-outline overflow-hidden">
                {document.reviews.map((rev) => (
                  <div key={rev.id} className="px-3.5 py-3 bg-surface">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-on-surface">
                          {rev.reviewerName}
                        </span>
                        <span className="text-[11px] text-on-surface-variant">
                          {rev.reviewerRole} • V{rev.versionNumber}
                        </span>
                      </div>
                      <span className="inline-flex items-center rounded border border-outline bg-surface-container px-2 py-0.5 text-[11px] font-medium text-on-surface whitespace-nowrap">
                        {KM_REVIEW_STATUS_LABELS[rev.status]}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-on-surface leading-relaxed">{rev.notes}</p>
                    {rev.recommendation && (
                      <p className="mt-1 text-xs text-on-surface-variant">
                        <span className="font-medium text-on-surface">Rekomendasi:</span>{' '}
                        {rev.recommendation}
                      </p>
                    )}
                    <div className="mt-1 text-[11px] text-on-surface-variant tabular-nums">
                      {formatKmDateTime(rev.reviewedAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="flex justify-end border-t border-outline px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-outline bg-surface px-4 py-2 text-xs font-medium text-on-surface hover:bg-surface-container whitespace-nowrap transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
