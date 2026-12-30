import React from 'react';
import { Check, CheckCircle2, CircleAlert, Clock } from 'lucide-react';
import { RanwasPlan, RanwasStatus } from '../../types';

export const RANWAS_STATUS_META: Record<
  RanwasStatus,
  { label: string; badgeCls: string; stepIndex: number }
> = {
  DRAFT: {
    label: 'Draft Ranwas',
    badgeCls: 'bg-surface-variant text-on-surface-variant border border-outline',
    stepIndex: 0,
  },
  PIA_DIAJUKAN: {
    label: 'PIA Diajukan',
    badgeCls: 'bg-warning-container text-on-warning-container',
    stepIndex: 0,
  },
  PIA_DISETUJUI: {
    label: 'PIA Disetujui',
    badgeCls: 'bg-accent-cyan-container text-on-accent-cyan-container',
    stepIndex: 1,
  },
  DPP_PKP_DIAJUKAN: {
    label: 'DPP & PKP Diajukan',
    badgeCls: 'bg-primary-container text-on-primary-container',
    stepIndex: 3,
  },
  REVISI: {
    label: 'Perlu Revisi',
    badgeCls: 'bg-danger-container text-on-danger-container',
    stepIndex: 1,
  },
  DISETUJUI: {
    label: 'Disetujui (Siap SPT)',
    badgeCls: 'bg-success-container text-on-success-container',
    stepIndex: 4,
  },
  TERBIT_SPT: {
    label: 'Terbit Usulan / SPT',
    badgeCls: 'bg-accent-purple-container text-on-accent-purple-container',
    stepIndex: 4,
  },
};

export const RanwasStatusBadge: React.FC<{ status: RanwasStatus }> = ({ status }) => {
  const meta = RANWAS_STATUS_META[status] || RANWAS_STATUS_META.DRAFT;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded font-label text-label-xs whitespace-nowrap ${meta.badgeCls}`}
    >
      {meta.label}
    </span>
  );
};

export interface RanwasChecklistItem {
  key: string;
  label: string;
  detail: string;
  passed: boolean;
}

export interface RanwasChecklistResult {
  items: RanwasChecklistItem[];
  passedCount: number;
  totalCount: number;
  percent: number;
  readyForSubmission: boolean;
  readyForSpt: boolean;
}

export function computeRanwasChecklist(plan: RanwasPlan): RanwasChecklistResult {
  const piaCleared = plan.pia.dikecualikan
    ? Boolean(plan.pia.alasanPengecualian.trim())
    : plan.pia.statusPia === 'Disetujui';

  const piaFieldsReady = plan.pia.dikecualikan
    ? Boolean(plan.pia.alasanPengecualian.trim())
    : Boolean(
        plan.pia.sasaranStrategis.trim() &&
          plan.pia.ruangLingkup.trim() &&
          plan.pia.kriteriaEvaluasi.trim()
      );

  const dppReady = Boolean(
    plan.dpp.nomorDpp.trim() &&
      plan.dpp.dasarPenugasan.trim() &&
      plan.dpp.tujuanPengawasan.trim() &&
      plan.dpp.objekPengawasan.trim() &&
      plan.dpp.periodeMulai &&
      plan.dpp.periodeSelesai
  );

  const teamReady =
    plan.dpp.susunanTim.length >= 2 ||
    Boolean(plan.penanggungJawab.trim() && plan.ketuaTim.trim());

  const pkpReady = plan.programKerja.length >= 1;

  const items: RanwasChecklistItem[] = [
    {
      key: 'identity',
      label: 'Identitas & Objek Pengawasan',
      detail: `${plan.judul ? 'Judul terisi' : 'Judul belum diisi'} · ${plan.opdNama || 'OPD belum dipilih'} (${plan.irban})`,
      passed: Boolean(plan.judul.trim() && plan.opdNama.trim()),
    },
    {
      key: 'pia-fields',
      label: 'Substansi & Profil Risiko PIA',
      detail: plan.pia.dikecualikan
        ? 'Menggunakan pengecualian PIA dengan alasan tertulis.'
        : `Profil Risiko ${plan.pia.profilRisiko} (Skor ${plan.pia.skorRisiko}/100)`,
      passed: piaFieldsReady,
    },
    {
      key: 'pia-approval',
      label: 'Persetujuan / Pengecualian PIA',
      detail: plan.pia.dikecualikan
        ? 'PIA dikecualikan dengan alasan.'
        : `Status PIA saat ini: ${plan.pia.statusPia}`,
      passed: piaCleared,
    },
    {
      key: 'dpp',
      label: 'Desain Perencanaan Pengawasan (DPP)',
      detail: dppReady
        ? `${plan.dpp.nomorDpp} · ${plan.dpp.periodeMulai} s.d. ${plan.dpp.periodeSelesai}`
        : 'Lengkapi nomor DPP, dasar penugasan, tujuan, dan periode.',
      passed: dppReady,
    },
    {
      key: 'team',
      label: 'Susunan Tim Pengawasan',
      detail:
        plan.dpp.susunanTim.length > 0
          ? `${plan.dpp.susunanTim.length} personel tim pengawasan terjadwal.`
          : 'Tambahkan minimal 2 personel pada tab DPP.',
      passed: teamReady,
    },
    {
      key: 'pkp',
      label: 'Program Kerja Pengawasan (PKP)',
      detail:
        plan.programKerja.length > 0
          ? `${plan.programKerja.length} langkah kerja pengujian terdefinisi.`
          : 'Tambahkan minimal 1 langkah kerja audit pada tab PKP.',
      passed: pkpReady,
    },
  ];

  const passedCount = items.filter((i) => i.passed).length;
  const totalCount = items.length;
  const percent = Math.round((passedCount / totalCount) * 100);

  return {
    items,
    passedCount,
    totalCount,
    percent,
    readyForSubmission: piaCleared && dppReady && teamReady && pkpReady,
    readyForSpt:
      (plan.status === 'DISETUJUI' || plan.status === 'TERBIT_SPT') &&
      dppReady &&
      teamReady &&
      pkpReady,
  };
}

export type RanwasTabKey = 'pia' | 'dpp' | 'pkp' | 'reviu' | 'riwayat';

const WORKFLOW_STAGES: {
  id: string;
  tab: RanwasTabKey;
  title: string;
  subtitle: string;
}[] = [
  { id: '1', tab: 'pia', title: '1. PIA', subtitle: 'Analisis Risiko Awal' },
  { id: '2', tab: 'dpp', title: '2. DPP', subtitle: 'Desain & Tim Audit' },
  { id: '3', tab: 'pkp', title: '3. PKP', subtitle: 'Program Kerja' },
  { id: '4', tab: 'reviu', title: '4. Reviu & Supervisi', subtitle: 'Persetujuan Pimpinan' },
  { id: '5', tab: 'reviu', title: '5. Terbit SPT', subtitle: 'Konversi Penugasan' },
];

export const RanwasWorkflowStepper: React.FC<{
  plan: RanwasPlan;
  activeTab: RanwasTabKey;
  onSelectTab: (tab: RanwasTabKey) => void;
}> = ({ plan, activeTab, onSelectTab }) => {
  const checklist = computeRanwasChecklist(plan);
  const statusStage = RANWAS_STATUS_META[plan.status]?.stepIndex ?? 0;

  const isStageDone = (idx: number) => {
    if (plan.status === 'TERBIT_SPT') return true;
    if (idx === 0) return plan.pia.statusPia === 'Disetujui' || plan.pia.dikecualikan;
    if (idx === 1) return checklist.items[3].passed && checklist.items[4].passed;
    if (idx === 2) return checklist.items[5].passed;
    if (idx === 3) return plan.status === 'DISETUJUI';
    return false;
  };

  return (
    <div className="bg-surface border border-outline rounded-xl p-4 shadow-sm">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {WORKFLOW_STAGES.map((stage, idx) => {
          const done = isStageDone(idx);
          const isCurrent =
            (activeTab === 'riwayat' ? idx === statusStage : stage.tab === activeTab && idx < 4) ||
            (idx === 4 && plan.status === 'TERBIT_SPT');

          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => onSelectTab(stage.tab)}
              className={`text-left rounded-lg border px-3 py-2.5 transition-colors flex items-start gap-2.5 ${
                isCurrent
                  ? 'border-primary bg-primary-container/50'
                  : done
                  ? 'border-success/40 bg-success-container/30 hover:bg-success-container/45'
                  : 'border-outline bg-background hover:bg-hover-tint'
              }`}
            >
              <span
                className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                  done
                    ? 'bg-success text-on-success'
                    : isCurrent
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-variant text-on-surface-variant'
                }`}
              >
                {done ? (
                  <Check className="w-3.5 h-3.5" aria-hidden={true} />
                ) : idx === 3 && plan.status === 'REVISI' ? (
                  <CircleAlert className="w-3.5 h-3.5" aria-hidden={true} />
                ) : (
                  <Clock className="w-3.5 h-3.5" aria-hidden={true} />
                )}
              </span>
              <div className="min-w-0">
                <p className="font-label text-label-sm text-on-surface truncate">{stage.title}</p>
                <p className="font-body text-body-xs text-on-surface-variant truncate">
                  {stage.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-3 pt-3 border-t border-outline flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-primary" aria-hidden={true} />
          <span className="font-body text-body-xs text-on-surface-variant">
            Kelengkapan Prasyarat Konversi SPT:
          </span>
          <span className="font-label text-label-sm text-on-surface tabular-nums">
            {checklist.passedCount}/{checklist.totalCount} poin ({checklist.percent}%)
          </span>
        </div>
        <div className="w-full sm:w-52 h-2 rounded-full bg-surface-variant overflow-hidden">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${checklist.percent}%` }}
          />
        </div>
      </div>
    </div>
  );
};
