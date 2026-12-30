import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCheck2,
  Plus,
  Send,
  Sparkles,
  Loader2,
  Trash2,
  Users,
} from 'lucide-react';
import { useApipStore } from '../../store/useApipStore';
import { RanwasDppData, RanwasPlan, TeamMember } from '../../types';
import { formatRupiah } from '../../utils/dateUtils';
import { exportRanwasDocx } from './planningTemplates';
import { AiDppFormSuggestion, requestAiDocDraft } from '../../utils/aiDraftClient';

interface DppTabProps {
  plan: RanwasPlan;
  onJumpToPia: () => void;
  onNextTab: () => void;
}

const TEAM_ROLE_OPTIONS: TeamMember['role'][] = [
  'Penanggung Jawab (PJ)',
  'Pengendali Mutu (PM)',
  'Pengendali Teknis (PT)',
  'Ketua Tim (KT)',
  'Anggota Tim (AT)',
];

export const DppTab: React.FC<DppTabProps> = ({ plan, onJumpToPia, onNextTab }) => {
  const {
    activeUser,
    masterOpd,
    masterPegawai,
    masterPenanggungJawab,
    docTemplates,
    settings,
    updateRanwasItem,
    showToast,
  } = useApipStore();

  const [form, setForm] = useState<RanwasDppData>(plan.dpp);
  const [selectedPegawaiId, setSelectedPegawaiId] = useState('');
  const [selectedRole, setSelectedRole] = useState<TeamMember['role']>('Anggota Tim (AT)');
  const [memberDays, setMemberDays] = useState<number>(plan.pia.estimasiHari || 5);
  const [exporting, setExporting] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    setForm(plan.dpp);
    setMemberDays(plan.pia.estimasiHari || 5);
  }, [plan.id, plan.dpp, plan.pia.estimasiHari]);

  const piaCleared = plan.pia.statusPia === 'Disetujui' || plan.pia.dikecualikan;
  const isLockedAfterSpt = plan.status === 'TERBIT_SPT';

  const activeEmployees = useMemo(
    () =>
      masterPegawai
        .filter((p) => p.aktif)
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
    [masterPegawai]
  );

  const dasarOptions = useMemo(() => {
    return (settings.dasarSpList || [])
      .filter((d) => d.aktif && d.tahunAnggaran === plan.tahun)
      .sort((a, b) => a.nomorUrut - b.nomorUrut);
  }, [plan.tahun, settings.dasarSpList]);

  const syncTeamLeaders = (team: TeamMember[]) => {
    const pj = team.find((m) => m.role === 'Penanggung Jawab (PJ)')?.name || plan.penanggungJawab;
    const pt = team.find((m) => m.role === 'Pengendali Teknis (PT)')?.name || plan.pengendaliTeknis;
    const kt = team.find((m) => m.role === 'Ketua Tim (KT)')?.name || plan.ketuaTim;
    return { penanggungJawab: pj, pengendaliTeknis: pt, ketuaTim: kt };
  };

  const handleAddTeamMember = () => {
    const emp = activeEmployees.find((p) => p.id === selectedPegawaiId);
    if (!emp) {
      showToast('Pilih pegawai aktif terlebih dahulu.', 'danger');
      return;
    }
    const alreadyExists = form.susunanTim.some(
      (m) => m.nip === emp.nip && m.role === selectedRole
    );
    if (alreadyExists) {
      showToast(`${emp.nama} dengan peran ${selectedRole} sudah tercantum dalam tim.`, 'info');
      return;
    }
    const nextMember: TeamMember = {
      id: `tm-rw-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      role: selectedRole,
      name: emp.nama,
      nip: emp.nip,
      pangkat: emp.pangkat,
      jabatan: emp.jabatan,
      days: Math.max(1, memberDays || 1),
    };
    setForm((prev) => ({ ...prev, susunanTim: [...prev.susunanTim, nextMember] }));
    setSelectedPegawaiId('');
  };

  const handleRemoveTeamMember = (memberId: string) => {
    setForm((prev) => ({
      ...prev,
      susunanTim: prev.susunanTim.filter((m) => m.id !== memberId),
    }));
  };

  const handleUpdateMemberDays = (memberId: string, days: number) => {
    setForm((prev) => ({
      ...prev,
      susunanTim: prev.susunanTim.map((m) =>
        m.id === memberId ? { ...m, days: Math.max(1, days || 1) } : m
      ),
    }));
  };

  const handleSaveDpp = (bumpRevision = false) => {
    const nextRev = bumpRevision ? (form.versiRevisi || 1) + 1 : form.versiRevisi || 1;
    const nextDpp = { ...form, versiRevisi: nextRev };
    const leaders = syncTeamLeaders(nextDpp.susunanTim);
    setForm(nextDpp);

    updateRanwasItem(plan.id, {
      ...leaders,
      opdNama: nextDpp.objekPengawasan || plan.opdNama,
      dpp: nextDpp,
      auditTrail: [
        ...plan.auditTrail,
        {
          id: `aud-rw-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: activeUser.name,
          role: activeUser.roleLabel,
          aksi: bumpRevision ? `Simpan Revisi DPP v${nextRev}` : 'Simpan DPP',
          detail: `${nextDpp.nomorDpp} · ${nextDpp.susunanTim.length} personel tim · ${nextDpp.catatanRevisi || 'Pembaruan data DPP.'}`,
        },
      ],
    });
    showToast(
      bumpRevision ? `Revisi DPP versi ${nextRev} disimpan.` : 'Desain Perencanaan Pengawasan (DPP) disimpan.',
      'success'
    );
  };

  const handleSubmitDppAndPkp = () => {
    if (!piaCleared) {
      showToast('Selesaikan persetujuan atau pengecualian PIA sebelum mengajukan DPP.', 'danger');
      return;
    }
    if (
      !form.nomorDpp.trim() ||
      !form.dasarPenugasan.trim() ||
      !form.tujuanPengawasan.trim() ||
      !form.periodeMulai ||
      !form.periodeSelesai
    ) {
      showToast('Lengkapi Nomor DPP, Dasar Penugasan, Tujuan, dan Periode Pelaksanaan.', 'danger');
      return;
    }
    if (form.susunanTim.length < 2) {
      showToast('Tambahkan minimal 2 personel pada Susunan Tim Pengawasan.', 'danger');
      return;
    }

    const leaders = syncTeamLeaders(form.susunanTim);
    updateRanwasItem(plan.id, {
      ...leaders,
      opdNama: form.objekPengawasan || plan.opdNama,
      dpp: form,
      status: 'DPP_PKP_DIAJUKAN',
      auditTrail: [
        ...plan.auditTrail,
        {
          id: `aud-rw-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: activeUser.name,
          role: activeUser.roleLabel,
          aksi: 'Ajukan DPP & PKP ke Supervisi',
          detail: `Mengajukan ${form.nomorDpp} (v${form.versiRevisi}) beserta ${plan.programKerja.length} langkah kerja PKP.`,
        },
      ],
    });
    showToast('DPP & PKP diajukan untuk Reviu & Supervisi pimpinan.', 'success');
    onNextTab();
  };

  const handleExportDocx = async () => {
    setExporting(true);
    try {
      const dppTemplate = docTemplates.find((t) => t.index === 10);
      const fileName = await exportRanwasDocx(
        { ...plan, dpp: form },
        'DPP',
        settings,
        masterPenanggungJawab,
        dppTemplate
      );
      showToast(`Dokumen DPP (${fileName}) berhasil diunduh.`, 'success');
    } catch {
      showToast('Gagal mengekspor dokumen DPP.', 'danger');
    } finally {
      setExporting(false);
    }
  };

  const handleGenerateAi = async () => {
    setAiLoading(true);
    try {
      const result = await requestAiDocDraft({
        docType: 'DPP',
        judul: plan.judul,
        opdNama: plan.opdNama,
        jenisPenugasan: plan.jenisPenugasan,
        tahun: plan.tahun,
        instruksiTambahan: `Sasaran awal PIA: ${plan.pia.sasaranStrategis}. Area fokus: ${plan.pia.areaFokus}.`,
      });
      const sug = result.formSuggestion as AiDppFormSuggestion | undefined;
      const nextForm: RanwasDppData = {
        ...form,
        tujuanPengawasan: sug?.tujuanPengawasan?.trim() || form.tujuanPengawasan,
        dasarPenugasan: form.dasarPenugasan || sug?.dasarPenugasan?.trim() || form.dasarPenugasan,
        catatanRevisi: sug?.catatanRevisi?.trim() || form.catatanRevisi,
        aiDraftSections: result.sections,
      };
      setForm(nextForm);
      updateRanwasItem(plan.id, {
        dpp: nextForm,
        auditTrail: [
          ...plan.auditTrail,
          {
            id: `aud-rw-${Date.now()}`,
            timestamp: new Date().toISOString(),
            actor: activeUser.name,
            role: activeUser.roleLabel,
            aksi: 'Generate Materi DPP dengan AI',
            detail: `Menyusun ulang tujuan dan ${result.sections.length} bagian resmi DPP (A–G) berbantuan AI.`,
          },
        ],
      });
      showToast('Materi DPP berhasil diisi dan disinkronkan dengan format resmi.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menghasilkan materi DPP dengan AI.',
        'danger'
      );
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Prerequisite Banner */}
      <div
        className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
          piaCleared
            ? 'bg-success-container/35 border-success/40 text-on-surface'
            : 'bg-warning-container/45 border-warning/50 text-on-surface'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {piaCleared ? (
            <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" aria-hidden={true} />
          ) : (
            <AlertCircle className="w-5 h-5 text-warning shrink-0 mt-0.5" aria-hidden={true} />
          )}
          <div>
            <p className="font-label text-label-md text-on-surface">
              {piaCleared
                ? plan.pia.dikecualikan
                  ? 'Prasyarat Terpenuhi (PIA Dikecualikan)'
                  : 'Prasyarat Terpenuhi (PIA Disetujui)'
                : 'Menunggu Persetujuan / Pengecualian PIA'}
            </p>
            <p className="font-body text-body-xs text-on-surface-variant">
              {piaCleared
                ? 'Anda dapat memfinalisasi desain pengawasan, susunan tim, dan mengajukan DPP bersama Program Kerja (PKP).'
                : 'Anda tetap dapat menyiapkan konsep DPP sekarang, namun pengajuan final ke Supervisi mensyaratkan PIA disetujui atau dikecualikan.'}
            </p>
          </div>
        </div>
        {!piaCleared && (
          <button
            type="button"
            onClick={onJumpToPia}
            className="px-3.5 py-2 rounded-lg bg-warning text-on-warning font-label text-label-sm whitespace-nowrap shrink-0"
          >
            Buka Tab PIA
          </button>
        )}
      </div>

      {/* Header Actions */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-headline text-title-lg text-on-surface">
              Desain Perencanaan Pengawasan (DPP)
            </h3>
            <span className="font-body text-body-xs text-primary font-semibold tabular-nums">
              · Revisi v{form.versiRevisi}
            </span>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            Tetapkan nomor DPP, dasar penugasan, jadwal pelaksanaan, susunan tim APIP, dan anggaran operasional.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isLockedAfterSpt && (
            <button
              type="button"
              onClick={handleGenerateAi}
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-primary/40 bg-primary-container/30 hover:bg-primary-container/50 font-label text-label-sm text-primary whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {aiLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden={true} />
              ) : (
                <Sparkles className="w-4 h-4" aria-hidden={true} />
              )}
              {aiLoading ? 'Menyusun AI...' : 'Bantu Isi AI'}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportDocx}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline bg-background hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Download className="w-4 h-4" aria-hidden={true} />
            Ekspor DPP (.docx)
          </button>
          {!isLockedAfterSpt && (
            <>
              <button
                type="button"
                onClick={() => handleSaveDpp(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline bg-surface hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap shrink-0"
              >
                <FileCheck2 className="w-4 h-4" aria-hidden={true} />
                Simpan DPP
              </button>
              <button
                type="button"
                onClick={() => handleSaveDpp(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline bg-background hover:bg-hover-tint font-label text-label-sm text-on-surface whitespace-nowrap shrink-0"
              >
                Simpan Revisi v{(form.versiRevisi || 1) + 1}
              </button>
              <button
                type="button"
                onClick={handleSubmitDppAndPkp}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-label-sm hover:opacity-95 whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden={true} />
                Ajukan DPP &amp; PKP
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main DPP Form */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Nomor DPP <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              disabled={isLockedAfterSpt}
              value={form.nomorDpp}
              onChange={(e) => setForm((prev) => ({ ...prev, nomorDpp: e.target.value }))}
              placeholder="DPP/700.1/001/ITDA/2027"
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Periode Mulai <span className="text-danger">*</span>
            </label>
            <input
              type="date"
              disabled={isLockedAfterSpt}
              value={form.periodeMulai}
              onChange={(e) => setForm((prev) => ({ ...prev, periodeMulai: e.target.value }))}
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Periode Selesai <span className="text-danger">*</span>
            </label>
            <input
              type="date"
              disabled={isLockedAfterSpt}
              value={form.periodeSelesai}
              onChange={(e) => setForm((prev) => ({ ...prev, periodeSelesai: e.target.value }))}
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1 gap-2">
              <label className="font-label text-label-sm text-on-surface">
                Dasar Penugasan <span className="text-danger">*</span>
              </label>
              {dasarOptions.length > 0 && !isLockedAfterSpt && (
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) {
                      setForm((prev) => ({ ...prev, dasarPenugasan: e.target.value }));
                    }
                  }}
                  className="max-w-[230px] rounded border border-outline bg-background px-2 py-1 font-body text-body-xs text-on-surface"
                >
                  <option value="">Ambil dari Dasar SP TA {plan.tahun}...</option>
                  {dasarOptions.map((d) => (
                    <option key={d.id} value={d.uraian}>
                      {d.nomorUrut}. {d.uraian.slice(0, 55)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <textarea
              rows={3}
              disabled={isLockedAfterSpt}
              value={form.dasarPenugasan}
              onChange={(e) => setForm((prev) => ({ ...prev, dasarPenugasan: e.target.value }))}
              placeholder="PKPT / Peraturan / Surat Perintah Kepala Daerah..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div>
            <label className="block font-label text-label-sm text-on-surface mb-1">
              Tujuan Pengawasan <span className="text-danger">*</span>
            </label>
            <textarea
              rows={3}
              disabled={isLockedAfterSpt}
              value={form.tujuanPengawasan}
              onChange={(e) => setForm((prev) => ({ ...prev, tujuanPengawasan: e.target.value }))}
              placeholder="Uraikan tujuan spesifik yang ingin diuji dan dicapai tim..."
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1 gap-2">
              <label className="font-label text-label-sm text-on-surface">
                Objek Pengawasan (Auditi)
              </label>
              {!isLockedAfterSpt && masterOpd.length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    const found = masterOpd.find((o) => o.id === e.target.value);
                    if (found) {
                      setForm((prev) => ({
                        ...prev,
                        objekPengawasan: found.nama,
                        lokasi: found.alamat || prev.lokasi,
                      }));
                    }
                  }}
                  className="max-w-[220px] rounded border border-outline bg-background px-2 py-1 font-body text-body-xs text-on-surface"
                >
                  <option value="">Pilih cepat Master Entitas...</option>
                  {masterOpd.slice(0, 120).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nama} ({o.kategori})
                    </option>
                  ))}
                </select>
              )}
            </div>
            <input
              type="text"
              disabled={isLockedAfterSpt}
              value={form.objekPengawasan}
              onChange={(e) => setForm((prev) => ({ ...prev, objekPengawasan: e.target.value }))}
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-label text-label-sm text-on-surface mb-1">
                Lokasi Pelaksanaan
              </label>
              <input
                type="text"
                disabled={isLockedAfterSpt}
                value={form.lokasi}
                onChange={(e) => setForm((prev) => ({ ...prev, lokasi: e.target.value }))}
                className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
              />
            </div>

            <div>
              <label className="block font-label text-label-sm text-on-surface mb-1">
                Biaya Operasional (Rp)
              </label>
              <input
                type="number"
                min={0}
                disabled={isLockedAfterSpt}
                value={form.biayaOperasional}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    biayaOperasional: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface tabular-nums"
              />
              <p className="mt-1 font-body text-body-xs text-on-surface-variant tabular-nums">
                {formatRupiah(form.biayaOperasional)}
              </p>
            </div>
          </div>
        </div>

        <div>
          <label className="block font-label text-label-sm text-on-surface mb-1">
            Catatan Revisi / Kontrol Versi DPP
          </label>
          <input
            type="text"
            disabled={isLockedAfterSpt}
            value={form.catatanRevisi}
            onChange={(e) => setForm((prev) => ({ ...prev, catatanRevisi: e.target.value }))}
            placeholder="Catat ringkasan perubahan tiap versi revisi DPP..."
            className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
          />
        </div>
      </div>

      {/* Team Builder */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" aria-hidden={true} />
            <h4 className="font-headline text-title-md text-on-surface">
              Susunan Tim Pengawasan ({form.susunanTim.length} Personel)
            </h4>
          </div>
        </div>

        {!isLockedAfterSpt && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <select
              value={selectedPegawaiId}
              onChange={(e) => setSelectedPegawaiId(e.target.value)}
              className="md:col-span-5 rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            >
              <option value="">-- Pilih Pegawai APIP Aktif --</option>
              {activeEmployees.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama} ({p.jabatan} · {p.irban})
                </option>
              ))}
            </select>

            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as TeamMember['role'])}
              className="md:col-span-4 rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            >
              {TEAM_ROLE_OPTIONS.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>

            <input
              type="number"
              min={1}
              value={memberDays}
              onChange={(e) => setMemberDays(Math.max(1, Number(e.target.value) || 1))}
              placeholder="Hari"
              title="Jumlah Hari Penugasan"
              className="md:col-span-1 rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface tabular-nums"
            />

            <button
              type="button"
              onClick={handleAddTeamMember}
              className="md:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary text-on-primary font-label text-label-sm px-3 py-2 hover:opacity-95 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden={true} />
              Tambah Tim
            </button>
          </div>
        )}

        {form.susunanTim.length === 0 ? (
          <p className="font-body text-body-sm text-on-surface-variant py-3 text-center border border-dashed border-outline rounded-lg">
            Belum ada personel tim pada DPP ini. Pilih pegawai aktif di atas untuk menyusun tim pengawasan.
          </p>
        ) : (
          <div className="overflow-x-auto border border-outline rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-navy-header text-on-navy-header">
                  <th className="px-3.5 py-2.5 font-label text-label-xs uppercase tracking-wide">
                    Peran Tim
                  </th>
                  <th className="px-3.5 py-2.5 font-label text-label-xs uppercase tracking-wide">
                    Nama &amp; NIP
                  </th>
                  <th className="px-3.5 py-2.5 font-label text-label-xs uppercase tracking-wide">
                    Pangkat / Jabatan
                  </th>
                  <th className="px-3.5 py-2.5 font-label text-label-xs uppercase tracking-wide">
                    Hari Kerja
                  </th>
                  {!isLockedAfterSpt && (
                    <th className="px-3.5 py-2.5 font-label text-label-xs uppercase tracking-wide text-right">
                      Aksi
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline bg-background">
                {form.susunanTim.map((member) => (
                  <tr key={member.id} className="hover:bg-hover-tint">
                    <td className="px-3.5 py-2.5 font-label text-label-sm text-on-surface">
                      {member.role}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <p className="font-label text-label-sm text-on-surface">{member.name}</p>
                      <p className="font-body text-body-xs text-on-surface-variant tabular-nums">
                        NIP. {member.nip}
                      </p>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <p className="font-body text-body-sm text-on-surface">{member.jabatan}</p>
                      <p className="font-body text-body-xs text-on-surface-variant">
                        {member.pangkat}
                      </p>
                    </td>
                    <td className="px-3.5 py-2.5">
                      {isLockedAfterSpt ? (
                        <span className="font-body text-body-sm tabular-nums">{member.days} hari</span>
                      ) : (
                        <input
                          type="number"
                          min={1}
                          value={member.days}
                          onChange={(e) =>
                            handleUpdateMemberDays(member.id, Number(e.target.value))
                          }
                          className="w-20 rounded border border-outline bg-surface px-2 py-1 font-body text-body-sm text-on-surface tabular-nums"
                        />
                      )}
                    </td>
                    {!isLockedAfterSpt && (
                      <td className="px-3.5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveTeamMember(member.id)}
                          aria-label={`Hapus ${member.name}`}
                          className="p-1.5 rounded-md text-danger hover:bg-danger-container/50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
