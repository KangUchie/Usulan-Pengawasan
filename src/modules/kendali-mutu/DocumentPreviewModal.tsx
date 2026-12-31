import React, { useEffect } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Printer,
  X,
} from 'lucide-react';
import { KmAssignmentDocument } from '../../types';
import {
  formatFileSize,
  formatKmDateTime,
  KM_STAGE_LABELS,
} from './kmSeeds';
import { KmStatusBadge } from './KmStatusBadge';
import { getKmSessionFile, triggerKmFileDownload } from './fileSessionCache';

interface DocumentPreviewModalProps {
  open: boolean;
  onClose: () => void;
  document: KmAssignmentDocument | null;
  assignmentLabel: string;
  onOpenHistory: () => void;
}

export const DocumentPreviewModal: React.FC<DocumentPreviewModalProps> = ({
  open,
  onClose,
  document,
  assignmentLabel,
  onOpenHistory,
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

  const sessionFile =
    document.currentVersion > 0
      ? getKmSessionFile(
          document.assignmentId,
          document.requirementId,
          document.currentVersion
        )
      : null;

  const handleDownload = () => {
    triggerKmFileDownload(
      document.assignmentId,
      document.requirementId,
      document.currentVersion
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="km-preview-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-outline bg-surface shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-start justify-between gap-3 border-b border-outline px-5 py-4 print:hidden">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-on-surface-variant">
              <FileText className="w-3.5 h-3.5 text-primary" />
              <span className="font-mono font-semibold text-primary">
                {document.requirementCode}
              </span>
              <span>•</span>
              <span>Tahap {KM_STAGE_LABELS[document.stage]}</span>
            </div>
            <h2 id="km-preview-title" className="mt-1 text-base font-bold text-on-surface truncate">
              Lembar Informasi Dokumen KM
            </h2>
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

        <div className="overflow-y-auto px-5 py-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-outline">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-on-surface">
                {document.title || document.requirementName}
              </h3>
              <p className="mt-0.5 text-xs text-on-surface-variant">{assignmentLabel}</p>
            </div>
            <KmStatusBadge status={document.status} />
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs">
            <div>
              <dt className="text-on-surface-variant">Persyaratan Dokumen</dt>
              <dd className="mt-0.5 font-medium text-on-surface">{document.requirementName}</dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Sifat Dokumen</dt>
              <dd className="mt-0.5 font-medium text-on-surface">
                {document.isMandatory ? 'Wajib' : 'Opsional / Kondisional'}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Nomor Dokumen</dt>
              <dd className="mt-0.5 font-medium text-on-surface font-mono">
                {document.documentNumber || '-'}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Tanggal Dokumen</dt>
              <dd className="mt-0.5 font-medium text-on-surface tabular-nums">
                {document.documentDate || '-'}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Nama Berkas Terakhir</dt>
              <dd className="mt-0.5 font-medium text-on-surface break-all">
                {document.currentFileName || 'Belum diunggah'}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Versi & Ukuran</dt>
              <dd className="mt-0.5 font-medium text-on-surface tabular-nums">
                {document.currentVersion > 0
                  ? `V${document.currentVersion} • ${formatFileSize(document.currentFileSizeBytes)}`
                  : '-'}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Diunggah Oleh</dt>
              <dd className="mt-0.5 font-medium text-on-surface">
                {document.lastUploadedBy || '-'}
                {document.lastUploadedAt && (
                  <span className="block text-[11px] font-normal text-on-surface-variant tabular-nums">
                    {formatKmDateTime(document.lastUploadedAt)}
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Pereviu Terakhir</dt>
              <dd className="mt-0.5 font-medium text-on-surface">
                {document.lastReviewedBy || '-'}
                {document.lastReviewedAt && (
                  <span className="block text-[11px] font-normal text-on-surface-variant tabular-nums">
                    {formatKmDateTime(document.lastReviewedAt)}
                  </span>
                )}
              </dd>
            </div>
          </dl>

          {document.description && (
            <div className="rounded-lg border border-outline bg-surface-container/40 px-3.5 py-2.5 text-xs">
              <div className="font-medium text-on-surface-variant mb-1">Keterangan</div>
              <p className="text-on-surface">{document.description}</p>
            </div>
          )}

          {document.lastReviewNotes && (
            <div className="rounded-lg border border-outline bg-surface-container/40 px-3.5 py-2.5 text-xs">
              <div className="font-medium text-on-surface-variant mb-1">Catatan Reviu Terakhir</div>
              <p className="text-on-surface leading-relaxed">{document.lastReviewNotes}</p>
            </div>
          )}

          {(document.approvedBy || document.finalizedBy) && (
            <div className="flex flex-wrap gap-4 border-t border-outline pt-3 text-xs">
              {document.approvedBy && (
                <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Disetujui: <strong>{document.approvedBy}</strong>
                  </span>
                </div>
              )}
              {document.finalizedBy && (
                <div className="flex items-center gap-1.5 text-primary">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    Difinalkan: <strong>{document.finalizedBy}</strong>
                  </span>
                </div>
              )}
            </div>
          )}

          {sessionFile && sessionFile.mimeType === 'application/pdf' && (
            <div className="rounded-lg border border-outline overflow-hidden print:hidden">
              <iframe
                title={`Pratinjau ${sessionFile.fileName}`}
                src={sessionFile.objectUrl}
                className="w-full h-64 bg-white"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline px-5 py-3 print:hidden">
          <button
            type="button"
            onClick={onOpenHistory}
            className="rounded-lg border border-outline bg-surface px-3 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container whitespace-nowrap"
          >
            Lihat Riwayat Versi
          </button>
          <div className="flex items-center gap-2">
            {sessionFile && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline bg-surface px-3 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Berkas</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-outline bg-surface px-3 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Ringkasan</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-on-primary hover:opacity-90 whitespace-nowrap"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
