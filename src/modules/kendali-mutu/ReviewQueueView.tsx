import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ClipboardCheck,
  Eye,
  Inbox,
  Search,
} from 'lucide-react';
import {
  AssignmentRecord,
  KmAssignmentDocument,
  KmDocumentStage,
} from '../../types';
import {
  formatKmDateTime,
  KM_STAGE_LABELS,
  KM_STAGE_OPTIONS,
} from './kmSeeds';
import { KmStatusBadge } from './KmStatusBadge';

interface ReviewQueueViewProps {
  documents: KmAssignmentDocument[];
  assignments: AssignmentRecord[];
  canReview: boolean;
  onReviewDocument: (doc: KmAssignmentDocument) => void;
  onPreviewDocument: (doc: KmAssignmentDocument) => void;
  onOpenAssignment: (assignmentId: string) => void;
}

export const ReviewQueueView: React.FC<ReviewQueueViewProps> = ({
  documents,
  assignments,
  canReview,
  onReviewDocument,
  onPreviewDocument,
  onOpenAssignment,
}) => {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'ALL' | KmDocumentStage>('ALL');

  const assignmentMap = useMemo(() => {
    const map = new Map<string, AssignmentRecord>();
    assignments.forEach((a) => map.set(a.id, a));
    return map;
  }, [assignments]);

  const queueItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents
      .filter(
        (doc) =>
          doc.status === 'DIUPLOAD' ||
          doc.status === 'DIREVIEW' ||
          doc.status === 'REVIEW_ULANG'
      )
      .filter((doc) => (stageFilter === 'ALL' ? true : doc.stage === stageFilter))
      .filter((doc) => {
        if (!q) return true;
        const assignment = assignmentMap.get(doc.assignmentId);
        const objek = assignment?.opdTargets?.map((o) => o.opdName).join(' ') || '';
        const haystack = [
          doc.requirementCode,
          doc.requirementName,
          doc.currentFileName || '',
          doc.lastUploadedBy || '',
          assignment?.nomorRegister || '',
          assignment?.nomorSp || '',
          assignment?.namaPenugasan || '',
          objek,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }, [documents, search, stageFilter, assignmentMap]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-outline bg-surface p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-sm font-bold text-on-surface">
              Antrean Reviu Dokumen Lintas Penugasan
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Menampilkan seluruh dokumen berstatus Menunggu Reviu, Sedang Direviu, atau Reviu Ulang.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode, dokumen, penugasan..."
                className="w-56 sm:w-64 rounded-lg border border-outline bg-background pl-8 pr-3 py-1.5 text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value as 'ALL' | KmDocumentStage)}
              className="rounded-lg border border-outline bg-background px-3 py-1.5 text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="ALL">Semua Tahap</option>
              {KM_STAGE_OPTIONS.map((stage) => (
                <option key={stage} value={stage}>
                  {KM_STAGE_LABELS[stage]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-outline bg-surface overflow-hidden">
        {queueItems.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Inbox className="w-8 h-8 text-on-surface-variant/60 mx-auto mb-2" />
            <p className="text-sm font-semibold text-on-surface">
              Tidak ada dokumen dalam antrean reviu
            </p>
            <p className="text-xs text-on-surface-variant mt-1">
              Dokumen yang baru diunggah atau diajukan reviu ulang akan otomatis muncul di sini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-outline bg-surface-container text-on-surface-variant uppercase tracking-wide text-[11px]">
                  <th className="py-3 px-4 font-semibold">Penugasan</th>
                  <th className="py-3 px-4 font-semibold">Kode & Dokumen</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Tahap</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 font-semibold">Pengunggah & Versi</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Diperbarui</th>
                  <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {queueItems.map((doc) => {
                  const assignment = assignmentMap.get(doc.assignmentId);
                  const objek =
                    assignment?.opdTargets?.[0]?.opdName ||
                    assignment?.namaPenugasan ||
                    doc.assignmentId;
                  return (
                    <tr
                      key={doc.id}
                      className="hover:bg-surface-container/60 transition-colors"
                    >
                      <td className="py-3 px-4 align-top min-w-[200px]">
                        <div className="font-semibold text-on-surface line-clamp-2">
                          {objek}
                        </div>
                        <div className="mt-0.5 text-[11px] font-mono text-on-surface-variant">
                          {assignment?.nomorRegister || doc.assignmentId}
                          {assignment?.nomorSp ? ` • ${assignment.nomorSp}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top min-w-[220px]">
                        <div className="font-mono text-[11px] font-semibold text-primary">
                          {doc.requirementCode}
                        </div>
                        <div className="font-medium text-on-surface mt-0.5">
                          {doc.requirementName}
                        </div>
                        {doc.currentFileName && (
                          <div className="text-[11px] text-on-surface-variant truncate max-w-[240px]">
                            {doc.currentFileName}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <span className="inline-flex items-center rounded border border-outline bg-background px-2 py-0.5 text-[11px] font-medium text-on-surface-variant">
                          {KM_STAGE_LABELS[doc.stage]}
                        </span>
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <KmStatusBadge status={doc.status} />
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <div className="text-on-surface font-medium">
                          {doc.lastUploadedBy || '-'}
                        </div>
                        <div className="text-[11px] text-on-surface-variant tabular-nums">
                          Versi V{doc.currentVersion || 1}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap text-on-surface-variant tabular-nums">
                        {formatKmDateTime(doc.updatedAt || doc.lastUploadedAt)}
                      </td>
                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onPreviewDocument(doc)}
                            className="inline-flex items-center gap-1 rounded-lg border border-outline bg-background px-2.5 py-1.5 text-[11px] font-medium text-on-surface hover:bg-surface-container transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Lihat</span>
                          </button>
                          <button
                            type="button"
                            disabled={!canReview || doc.isLocked}
                            onClick={() => onReviewDocument(doc)}
                            className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-on-primary hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            <span>Reviu</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenAssignment(doc.assignmentId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-outline bg-background px-2.5 py-1.5 text-[11px] font-medium text-primary hover:bg-surface-container transition-colors"
                            title="Buka Penugasan"
                          >
                            <span>Buka</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
