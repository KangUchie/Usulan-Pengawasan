import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileOutput,
  History,
  MessageSquarePlus,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useApipStore } from '../../store/useApipStore';
import { RanwasPlan } from '../../types';
import { formatDateTimeId } from '../../utils/dateUtils';
import { computeRanwasChecklist } from './PlanningBadges';

interface ReviewTabProps {
  plan: RanwasPlan;
}

export const ReviewTab: React.FC<ReviewTabProps> = ({ plan }) => {
  const {
    activeUser,
    updateRanwasItem,
    convertRanwasToAssignment,
    setActiveRoute,
    openAssignmentForEdit,
    showToast,
  } = useApipStore();

  const [comment, setComment] = useState('');
  const [tahap, setTahap] = useState<'PIA' | 'DPP' | 'PKP' | 'Supervisi'>('Supervisi');

  const checklist = computeRanwasChecklist(plan);
  const canSupervise =
    activeUser.role === 'Admin' ||
    activeUser.role === 'Inspektur' ||
    activeUser.role === 'Irban' ||
    activeUser.role === 'Pengendali Teknis';
  const isLockedAfterSpt = plan.status === 'TERBIT_SPT';

  const handleReviewAction = (keputusan: 'Catatan' | 'Setujui' | 'Revisi') => {
    if ((keputusan === 'Revisi' || keputusan === 'Catatan') && !comment.trim()) {
      showToast('Isi komentar supervisi / catatan reviu terlebih dahulu.', 'danger');
      return;
    }

    if (keputusan === 'Setujui' && !checklist.readyForSubmission) {
      showToast(
        'Checklist kesiapan belum 100% terpenuhi (pastikan PIA disetujui/dikecualikan, DPP lengkap, tim & PKP tersedia).',
        'danger'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const nextStatus =
      keputusan === 'Setujui'
        ? 'DISETUJUI'
        : keputusan === 'Revisi'
        ? 'REVISI'
        : plan.status;

    updateRanwasItem(plan.id, {
      status: nextStatus,
      reviewNotes: [
        ...plan.reviewNotes,
        {
          id: `rev-${Date.now()}`,
          timestamp: nowIso,
          reviewer: activeUser.name,
          role: activeUser.roleLabel,
          tahap,
          keputusan,
          komentar:
            comment.trim() ||
            (keputusan === 'Setujui'
              ? 'Seluruh dokumen Ranwas (PIA, DPP, PKP) disetujui untuk konversi SPT.'
              : ''),
        },
      ],
      auditTrail: [
        ...plan.auditTrail,
        {
          id: `aud-rw-${Date.now()}`,
          timestamp: nowIso,
          actor: activeUser.name,
          role: activeUser.roleLabel,
          aksi:
            keputusan === 'Setujui'
              ? 'Persetujuan Supervisi Ranwas'
              : keputusan === 'Revisi'
              ? 'Permintaan Revisi Supervisi'
              : `Catatan Reviu (${tahap})`,
          detail:
            comment.trim() ||
            `Keputusan supervisi: ${keputusan} pada tahap ${tahap}.`,
        },
      ],
    });

    setComment('');
    showToast(
      keputusan === 'Setujui'
        ? 'Rencana Pengawasan disetujui dan siap dikonversi menjadi Usulan / SPT.'
        : keputusan === 'Revisi'
        ? 'Rencana Pengawasan dikembalikan untuk revisi.'
        : 'Catatan reviu berhasil ditambahkan.',
      keputusan === 'Revisi' ? 'info' : 'success'
    );
  };

  const handleConvert = (submitDirectly: boolean) => {
    const created = convertRanwasToAssignment(plan.id, submitDirectly);
    if (created && !submitDirectly) {
      openAssignmentForEdit(created.id);
    }
  };

  return (
    <div className="space-y-5">
      {/* Automated Checklist */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-primary" aria-hidden={true} />
            <div>
              <h3 className="font-headline text-title-lg text-on-surface">
                Checklist Kesiapan Otomatis (PIA, DPP, Tim &amp; PKP)
              </h3>
              <p className="font-body text-body-xs text-on-surface-variant">
                Validasi prasyarat kendali mutu sebelum persetujuan final dan konversi ke Usulan / SPT.
              </p>
            </div>
          </div>
          <span
            className={`font-label text-label-sm tabular-nums ${
              checklist.readyForSubmission ? 'text-success' : 'text-warning'
            }`}
          >
            {checklist.passedCount}/{checklist.totalCount} Terpenuhi ({checklist.percent}%)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {checklist.items.map((item) => (
            <div
              key={item.key}
              className={`rounded-lg border p-3.5 flex items-start gap-2.5 ${
                item.passed
                  ? 'border-success/40 bg-success-container/25'
                  : 'border-outline bg-background'
              }`}
            >
              {item.passed ? (
                <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" aria-hidden={true} />
              ) : (
                <XCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" aria-hidden={true} />
              )}
              <div className="min-w-0">
                <p className="font-label text-label-sm text-on-surface">{item.label}</p>
                <p className="font-body text-body-xs text-on-surface-variant">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Conversion to SPT / Usulan Penugasan */}
      <div className="bg-surface border border-primary/40 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
            <FileOutput className="w-5 h-5" aria-hidden={true} />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="font-headline text-title-md text-on-surface">
              Konversi ke Usulan Penugasan / Penerbitan SPT
            </h4>
            <p className="font-body text-body-sm text-on-surface-variant">
              Mengonversi rencana pengawasan yang telah disetujui menjadi register Usulan Penugasan nyata lengkap dengan objek auditi, susunan tim, jadwal, dan estimasi anggaran.
            </p>
          </div>
        </div>

        {plan.status === 'TERBIT_SPT' && plan.convertedNomorRegister ? (
          <div className="rounded-lg border border-success/40 bg-success-container/30 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="font-label text-label-md text-on-surface">
                Sudah Dikonversi ke Register {plan.convertedNomorRegister}
              </p>
              <p className="font-body text-body-xs text-on-surface-variant">
                Usulan penugasan telah tercatat pada alur Verifikasi, Persetujuan, dan Penerbitan Nomor SP.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {plan.convertedAssignmentId && (
                <button
                  type="button"
                  onClick={() => openAssignmentForEdit(plan.convertedAssignmentId!)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline bg-surface hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap shrink-0"
                >
                  Buka di Usulan Penugasan
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveRoute('daftar')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-on-primary font-label text-label-sm hover:opacity-95 whitespace-nowrap shrink-0"
              >
                Lihat Daftar Penugasan
                <ArrowRight className="w-4 h-4" aria-hidden={true} />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
            <p className="font-body text-body-xs text-on-surface-variant">
              {plan.status === 'DISETUJUI'
                ? 'Rencana telah disetujui pimpinan dan siap dikonversi menjadi Usulan / SPT.'
                : 'Konversi akan aktif setelah Rencana Pengawasan berstatus "Disetujui (Siap SPT)".'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={plan.status !== 'DISETUJUI'}
                onClick={() => handleConvert(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline bg-background hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Konversi sebagai Draft Usulan
              </button>
              <button
                type="button"
                disabled={plan.status !== 'DISETUJUI'}
                onClick={() => handleConvert(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-label-sm hover:opacity-95 whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <FileOutput className="w-4 h-4" aria-hidden={true} />
                Konversi &amp; Ajukan Usulan SPT
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Supervision Decision Form */}
      {!isLockedAfterSpt && (
        <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" aria-hidden={true} />
            <h4 className="font-headline text-title-md text-on-surface">
              Panel Reviu &amp; Keputusan Supervisi
            </h4>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block font-label text-label-sm text-on-surface mb-1">
                Tahap Reviu
              </label>
              <select
                value={tahap}
                onChange={(e) =>
                  setTahap(e.target.value as 'PIA' | 'DPP' | 'PKP' | 'Supervisi')
                }
                className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
              >
                <option value="Supervisi">Supervisi Akhir</option>
                <option value="DPP">Desain Perencanaan (DPP)</option>
                <option value="PKP">Program Kerja (PKP)</option>
                <option value="PIA">Identifikasi Awal (PIA)</option>
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block font-label text-label-sm text-on-surface mb-1">
                Catatan / Arahan Supervisi
              </label>
              <input
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Tuliskan catatan reviu mutu, arahan perbaikan, atau dasar persetujuan..."
                className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => handleReviewAction('Catatan')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline bg-background hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap shrink-0"
            >
              <MessageSquarePlus className="w-4 h-4" aria-hidden={true} />
              Tambah Catatan
            </button>
            {canSupervise && (
              <>
                <button
                  type="button"
                  onClick={() => handleReviewAction('Revisi')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-danger text-danger hover:bg-danger-container/40 font-label text-label-sm whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden={true} />
                  Minta Revisi
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewAction('Setujui')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-success text-on-success hover:opacity-95 font-label text-label-sm whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden={true} />
                  Setujui Rencana (Siap SPT)
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Review Notes List */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm space-y-3">
        <h4 className="font-headline text-title-md text-on-surface">
          Catatan Reviu &amp; Supervisi ({plan.reviewNotes.length})
        </h4>
        {plan.reviewNotes.length === 0 ? (
          <p className="font-body text-body-sm text-on-surface-variant">
            Belum ada catatan reviu yang tercatat.
          </p>
        ) : (
          <div className="divide-y divide-outline border border-outline rounded-lg overflow-hidden">
            {plan.reviewNotes
              .slice()
              .reverse()
              .map((note) => (
                <div key={note.id} className="bg-background p-3.5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-body text-body-xs text-on-surface-variant">
                      <strong className="font-label text-label-sm text-on-surface">
                        {note.reviewer}
                      </strong>{' '}
                      · {note.role} · <span className="text-primary font-semibold">{note.tahap} ({note.keputusan})</span>
                    </p>
                    <span className="font-body text-body-xs text-on-surface-variant tabular-nums">
                      {formatDateTimeId(note.timestamp)}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-on-surface">{note.komentar}</p>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const HistoryTab: React.FC<{ plan: RanwasPlan }> = ({ plan }) => {
  return (
    <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm space-y-4">
      <div className="flex items-center gap-2">
        <History className="w-5 h-5 text-primary" aria-hidden={true} />
        <div>
          <h3 className="font-headline text-title-lg text-on-surface">
            Riwayat Audit Perencanaan ({plan.auditTrail.length})
          </h3>
          <p className="font-body text-body-xs text-on-surface-variant">
            Jejak kronologis penyusunan, revisi, persetujuan PIA/DPP/PKP, hingga penerbitan Usulan / SPT.
          </p>
        </div>
      </div>

      {plan.auditTrail.length === 0 ? (
        <p className="font-body text-body-sm text-on-surface-variant py-4">
          Belum ada catatan riwayat pada rencana pengawasan ini.
        </p>
      ) : (
        <div className="overflow-x-auto border border-outline rounded-lg">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-navy-header text-on-navy-header">
                <th className="px-3.5 py-2.5 font-label text-label-xs uppercase tracking-wide">
                  Waktu
                </th>
                <th className="px-3.5 py-2.5 font-label text-label-xs uppercase tracking-wide">
                  Pelaksana
                </th>
                <th className="px-3.5 py-2.5 font-label text-label-xs uppercase tracking-wide">
                  Aksi
                </th>
                <th className="px-3.5 py-2.5 font-label text-label-xs uppercase tracking-wide">
                  Detail Perubahan
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline bg-background">
              {plan.auditTrail
                .slice()
                .reverse()
                .map((log) => (
                  <tr key={log.id} className="hover:bg-hover-tint align-top">
                    <td className="px-3.5 py-2.5 whitespace-nowrap font-body text-body-xs text-on-surface-variant tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-primary" aria-hidden={true} />
                        {formatDateTimeId(log.timestamp)}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <p className="font-label text-label-sm text-on-surface">{log.actor}</p>
                      <p className="font-body text-body-xs text-on-surface-variant">{log.role}</p>
                    </td>
                    <td className="px-3.5 py-2.5 font-label text-label-sm text-primary whitespace-nowrap">
                      {log.aksi}
                    </td>
                    <td className="px-3.5 py-2.5 font-body text-body-sm text-on-surface">
                      {log.detail}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
