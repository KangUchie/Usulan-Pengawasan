import React, { useEffect, useState } from 'react';
import { AlertCircle, Download, FileUp, Upload, X } from 'lucide-react';
import {
  KmAssignmentDocument,
  KmDocumentRequirement,
  KmUploadPayload,
} from '../../types';
import { formatFileSize, KM_STAGE_LABELS } from './kmSeeds';
import { downloadKmSampleTemplate } from './fileSessionCache';

interface UploadDocumentModalProps {
  open: boolean;
  onClose: () => void;
  assignmentId: string;
  assignmentLabel: string;
  requirement: KmDocumentRequirement | null;
  document: KmAssignmentDocument | null;
  onSubmit: (payload: KmUploadPayload) => void;
}

export const UploadDocumentModal: React.FC<UploadDocumentModalProps> = ({
  open,
  onClose,
  assignmentId,
  assignmentLabel,
  requirement,
  document,
  onSubmit,
}) => {
  const [documentNumber, setDocumentNumber] = useState('');
  const [documentDate, setDocumentDate] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [changeNotes, setChangeNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fallbackFileName, setFallbackFileName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !requirement) return;
    setDocumentNumber(document?.documentNumber || '');
    setDocumentDate(document?.documentDate || new Date().toISOString().slice(0, 10));
    setTitle(document?.title || requirement.name);
    setDescription(document?.description || '');
    setChangeNotes(
      document && document.currentVersion > 0
        ? `Perbaikan / revisi versi V${document.currentVersion + 1}`
        : 'Unggah awal dokumen kendali mutu'
    );
    setSelectedFile(null);
    setFallbackFileName('');
    setError('');
  }, [open, requirement, document]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !requirement) return null;

  const nextVersionNumber = (document?.currentVersion || 0) + 1;
  const isRevision = nextVersionNumber > 1;
  const allowedList = requirement.allowedExtensions.map((e) => e.toLowerCase());
  const acceptAttr = allowedList.map((e) => `.${e}`).join(',');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (allowedList.length > 0 && !allowedList.includes(ext)) {
      setError(`Ekstensi .${ext} tidak diizinkan. Gunakan: ${allowedList.join(', ')}.`);
      setSelectedFile(null);
      return;
    }
    const maxBytes = requirement.maxFileSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      setError(`Ukuran berkas melebihi batas maksimal ${requirement.maxFileSizeMb} MB.`);
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
    setFallbackFileName(file.name);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedName = selectedFile?.name || fallbackFileName.trim();
    if (!resolvedName) {
      setError('Pilih berkas dokumen atau isi nama berkas yang diarsipkan.');
      return;
    }
    if (!changeNotes.trim()) {
      setError('Catatan perubahan / keterangan unggah wajib diisi.');
      return;
    }

    onSubmit({
      assignmentId,
      requirementId: requirement.id,
      documentNumber: documentNumber.trim() || undefined,
      documentDate: documentDate || undefined,
      title: title.trim() || requirement.name,
      description: description.trim() || undefined,
      changeNotes: changeNotes.trim(),
      fileName: resolvedName,
      fileSizeBytes: selectedFile?.size || 0,
      mimeType: selectedFile?.type || 'application/pdf',
      fileObj: selectedFile,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="km-upload-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-outline bg-surface shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-start justify-between gap-3 border-b border-outline px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-on-surface-variant">
              <span className="font-mono text-primary font-semibold">{requirement.code}</span>
              <span>•</span>
              <span>Tahap {KM_STAGE_LABELS[requirement.stage]}</span>
              <span>•</span>
              <span className="font-semibold text-on-surface tabular-nums">
                Versi V{nextVersionNumber}
              </span>
            </div>
            <h2 id="km-upload-title" className="mt-1 text-base font-bold text-on-surface truncate">
              {isRevision ? 'Unggah Revisi Dokumen' : 'Unggah Dokumen Kendali Mutu'}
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
          <div className="rounded-lg border border-outline bg-surface-container/60 px-3.5 py-2.5">
            <div className="text-sm font-semibold text-on-surface">{requirement.name}</div>
            <p className="mt-0.5 text-xs text-on-surface-variant">{requirement.description}</p>
            {requirement.sampleTemplateFileName && (
              <div className="mt-2.5 pt-2.5 border-t border-outline flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 text-xs">
                  <span className="font-semibold text-on-surface">Acuan Contoh Template:</span>{' '}
                  <span className="text-on-surface-variant" title={requirement.sampleTemplateFileName}>
                    {requirement.sampleTemplateFileName}
                  </span>
                  <span className="text-[11px] text-on-surface-variant tabular-nums ml-1.5">
                    ({formatFileSize(requirement.sampleTemplateSizeBytes)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => downloadKmSampleTemplate(requirement)}
                  disabled={!requirement.sampleTemplateDataUrl}
                  title={
                    requirement.sampleTemplateDataUrl
                      ? `Unduh contoh ${requirement.sampleTemplateFileName}`
                      : 'File contoh template belum tersedia di sesi ini'
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-outline bg-background px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-surface-container disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Contoh</span>
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Nomor Dokumen
              </label>
              <input
                type="text"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                placeholder="Contoh: 700.1/01/ITDA/2026"
                className="w-full rounded-lg border border-outline bg-background px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface-variant mb-1">
                Tanggal Dokumen
              </label>
              <input
                type="date"
                value={documentDate}
                onChange={(e) => setDocumentDate(e.target.value)}
                className="w-full rounded-lg border border-outline bg-background px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Judul / Perihal Dokumen
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={requirement.name}
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Berkas Dokumen <span className="text-rose-500">*</span>
            </label>
            <label className="flex flex-col items-center justify-center rounded-lg border border-dashed border-outline bg-surface-container/40 px-4 py-4 text-center cursor-pointer hover:border-primary transition-colors">
              <FileUp className="w-5 h-5 text-primary mb-1.5" />
              <span className="text-xs font-medium text-on-surface">
                {selectedFile ? selectedFile.name : 'Klik untuk memilih berkas dari perangkat'}
              </span>
              <span className="mt-0.5 text-[11px] text-on-surface-variant">
                {selectedFile
                  ? `Ukuran: ${formatFileSize(selectedFile.size)}`
                  : `Format: ${allowedList.map((x) => x.toUpperCase()).join(', ')} • Maks ${requirement.maxFileSizeMb} MB`}
              </span>
              <input
                type="file"
                accept={acceptAttr}
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
            <div className="mt-2">
              <input
                type="text"
                value={fallbackFileName}
                onChange={(e) => {
                  setFallbackFileName(e.target.value);
                  if (selectedFile && e.target.value !== selectedFile.name) {
                    setSelectedFile(null);
                  }
                }}
                placeholder="Atau catat nama arsip berkas (contoh: LHP_Final_2026.pdf)"
                className="w-full rounded-lg border border-outline bg-background px-3 py-1.5 text-xs text-on-surface focus:outline-none focus:border-primary"
              />
              <p className="mt-1 text-[11px] text-on-surface-variant">
                Metadata tersimpan ke sinkronisasi cloud; berkas lokal dapat langsung diunduh ulang selama sesi aktif.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Catatan Perubahan / Keterangan Versi <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              value={changeNotes}
              onChange={(e) => setChangeNotes(e.target.value)}
              placeholder="Jelaskan isi dokumen atau tindak lanjut perbaikan dari reviu sebelumnya..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-on-surface-variant mb-1">
              Ringkasan Tambahan (Opsional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Lokasi arsip fisik, tautan folder, atau catatan pendukung"
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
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
              <Upload className="w-3.5 h-3.5" />
              <span>{isRevision ? `Unggah Revisi V${nextVersionNumber}` : 'Simpan & Ajukan Reviu'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
