import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileOutput,
  FolderOpen,
  Layers,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { getTahunAnggaranOptions, useApipStore } from '../store/useApipStore';
import {
  AUDITI_CATEGORIES,
  AuditiCategory,
  IRBAN_OPTIONS,
  IrbanCode,
  OpdTarget,
  PkptProgram,
  RanwasPlan,
  RanwasStatus,
} from '../types';
import { formatRupiah } from '../utils/dateUtils';
import { filterListByIrban, shouldFilterByIrban } from '../utils/irbanFilter';
import {
  computeRanwasChecklist,
  RANWAS_STATUS_META,
  RanwasStatusBadge,
  RanwasTabKey,
  RanwasWorkflowStepper,
} from '../modules/ranwas/PlanningBadges';
import { PiaTab } from '../modules/ranwas/PiaTab';
import { DppTab } from '../modules/ranwas/DppTab';
import { WorkProgramTab } from '../modules/ranwas/WorkProgramTab';
import { HistoryTab, ReviewTab } from '../modules/ranwas/ReviewAndHistoryTabs';
import { exportRanwasDocx, RanwasDocKind } from '../modules/ranwas/planningTemplates';

function mapPelaksanaToIrban(pelaksana: string): IrbanCode {
  const s = pelaksana.toLowerCase();
  if (s.includes('iii') || s.includes('3')) return 'Irban III';
  if (s.includes('ii') || s.includes('2')) return 'Irban II';
  if (s.includes('akuntabilitas') || s.includes('arb')) return 'Irban ARB';
  if (s.includes('khusus')) return 'Irban Khusus';
  if (s.includes('sekretariat')) return 'Sekretariat';
  return 'Irban I';
}

function makeNextRanwasCode(items: RanwasPlan[], year: number): string {
  let maxSeq = 0;
  items.forEach((item) => {
    const match = item.kodeRanwas.match(/RANWAS-\d{4}-(\d+)/i);
    if (match) {
      const seq = parseInt(match[1], 10);
      if (seq > maxSeq) maxSeq = seq;
    }
  });
  return `RANWAS-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
}

export const RanwasPage: React.FC = () => {
  const {
    ranwasItems,
    addRanwasItem,
    deleteRanwasItem,
    pkptItems,
    masterOpd,
    masterPegawai,
    masterJenisPengawasan,
    masterPenanggungJawab,
    docTemplates,
    settings,
    tahunAnggaran,
    activeUser,
    showToast,
  } = useApipStore();

  const isAdmin = activeUser.role === 'Admin';
  const isIrbanScoped = shouldFilterByIrban(activeUser.role) && Boolean(activeUser.irban);
  const [selectedYear, setSelectedYear] = useState<string>(String(tahunAnggaran));
  const [irbanFilter, setIrbanFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [query, setQuery] = useState('');

  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<RanwasTabKey>('pia');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RanwasPlan | null>(null);
  const [exportingKind, setExportingKind] = useState<RanwasDocKind | null>(null);

  useEffect(() => {
    if (!isAdmin) {
      setSelectedYear(String(tahunAnggaran));
    }
  }, [isAdmin, tahunAnggaran]);

  const effectiveYearFilter = isAdmin ? selectedYear : String(tahunAnggaran);

  const scopedPlans = useMemo(
    () => filterListByIrban(ranwasItems, activeUser),
    [ranwasItems, activeUser]
  );

  const yearOptions = useMemo(() => {
    const set = new Set<number>(getTahunAnggaranOptions(settings, tahunAnggaran));
    scopedPlans.forEach((r) => set.add(r.tahun));
    return Array.from(set).sort((a, b) => a - b);
  }, [scopedPlans, settings, tahunAnggaran]);

  const filteredPlans = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedPlans.filter((plan) => {
      const matchYear =
        effectiveYearFilter === 'ALL' || plan.tahun === Number(effectiveYearFilter);
      const matchIrban = isIrbanScoped || !irbanFilter || plan.irban === irbanFilter;
      const matchStatus = !statusFilter || plan.status === statusFilter;
      const targetsText = (plan.opdTargets || []).map((t) => t.opdName).join(' ');
      const matchQuery =
        !q ||
        `${plan.kodeRanwas} ${plan.judul} ${plan.opdNama} ${targetsText} ${plan.pkptKode || ''} ${plan.jenisPenugasan} ${plan.irban}`
          .toLowerCase()
          .includes(q);
      return matchYear && matchIrban && matchStatus && matchQuery;
    });
  }, [effectiveYearFilter, irbanFilter, isIrbanScoped, query, scopedPlans, statusFilter]);

  const kpis = useMemo(() => {
    const total = filteredPlans.length;
    const piaStage = filteredPlans.filter(
      (p) => p.status === 'DRAFT' || p.status === 'PIA_DIAJUKAN' || p.status === 'REVISI'
    ).length;
    const reviewStage = filteredPlans.filter(
      (p) => p.status === 'PIA_DISETUJUI' || p.status === 'DPP_PKP_DIAJUKAN'
    ).length;
    const readyOrSpt = filteredPlans.filter(
      (p) => p.status === 'DISETUJUI' || p.status === 'TERBIT_SPT'
    ).length;
    return { total, piaStage, reviewStage, readyOrSpt };
  }, [filteredPlans]);

  const activePlan = useMemo(
    () => scopedPlans.find((p) => p.id === activePlanId) || null,
    [activePlanId, scopedPlans]
  );

  const scopedPkptOptions = useMemo(() => {
    const byYear = isAdmin ? pkptItems : pkptItems.filter((p) => p.tahun === tahunAnggaran);
    return filterListByIrban(byYear, activeUser);
  }, [pkptItems, tahunAnggaran, isAdmin, activeUser]);

  // Registration modal form state
  const [selectedPkptId, setSelectedPkptId] = useState('');
  const [formTahun, setFormTahun] = useState<number>(tahunAnggaran);
  const [formJudul, setFormJudul] = useState('');
  const [formJenis, setFormJenis] = useState(
    masterJenisPengawasan.find((j) => j.aktif)?.nama || 'Audit Ketaatan'
  );
  const [formIrban, setFormIrban] = useState<IrbanCode>(activeUser.irban || 'Irban II');
  const [formKategori, setFormKategori] = useState<AuditiCategory>('OPD');
  const [formOpdNama, setFormOpdNama] = useState('');
  const [formPimpinan, setFormPimpinan] = useState('');
  const [formAlamat, setFormAlamat] = useState('');
  const [formExtraTargets, setFormExtraTargets] = useState<OpdTarget[]>([]);
  const [formDasar, setFormDasar] = useState('');
  const [formSasaran, setFormSasaran] = useState('');
  const [formHari, setFormHari] = useState<number>(10);
  const [formBiaya, setFormBiaya] = useState<number>(8500000);
  const [formDikecualikan, setFormDikecualikan] = useState(false);
  const [formAlasanPengecualian, setFormAlasanPengecualian] = useState('');

  const opdByCategory = useMemo(
    () =>
      masterOpd
        .filter((o) => o.kategori === formKategori)
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
    [formKategori, masterOpd]
  );

  const openCreateModal = () => {
    setSelectedPkptId('');
    setFormTahun(tahunAnggaran);
    setFormJudul('');
    setFormJenis(masterJenisPengawasan.find((j) => j.aktif)?.nama || 'Audit Ketaatan');
    setFormIrban(activeUser.irban || 'Irban II');
    setFormKategori('OPD');
    setFormOpdNama('');
    setFormPimpinan('');
    setFormAlamat('');
    setFormExtraTargets([]);
    setFormDasar(
      (settings.dasarSpList || []).find((d) => d.aktif && d.tahunAnggaran === tahunAnggaran)
        ?.uraian || `Program Kerja Pengawasan Tahunan (PKPT) Tahun Anggaran ${tahunAnggaran}`
    );
    setFormSasaran('');
    setFormHari(10);
    setFormBiaya(8500000);
    setFormDikecualikan(false);
    setFormAlasanPengecualian('');
    setCreateModalOpen(true);
  };

  const handleAddTargetToModal = () => {
    const nama = formOpdNama.trim();
    if (!nama) {
      showToast('Pilih atau ketik nama Objek Sasaran terlebih dahulu.', 'danger');
      return;
    }
    if (formExtraTargets.some((t) => t.opdName.toLowerCase() === nama.toLowerCase())) {
      showToast(`Objek Sasaran "${nama}" sudah ditambahkan.`, 'info');
      return;
    }
    const matchedOpd = masterOpd.find((o) => o.nama.toLowerCase() === nama.toLowerCase());
    setFormExtraTargets((prev) => [
      ...prev,
      {
        id: `tgt-rw-${Date.now()}-${prev.length + 1}`,
        kategoriEntitas: formKategori,
        opdName: nama,
        auditiName: formPimpinan.trim() || matchedOpd?.pimpinan || '-',
        tujuanSppd: nama,
        alamat: formAlamat.trim() || matchedOpd?.alamat || 'Kabupaten Sumedang',
      },
    ]);
    setFormOpdNama('');
    setFormPimpinan('');
    setFormAlamat('');
  };

  const handleSelectPkpt = (pkptId: string) => {
    setSelectedPkptId(pkptId);
    const found: PkptProgram | undefined = pkptItems.find((p) => p.id === pkptId);
    if (!found) return;
    setFormJudul(found.namaAktivitas || found.judulProgram);
    if (isAdmin || !activeUser.irban) {
      setFormIrban(mapPelaksanaToIrban(found.pelaksanaIrban));
    }
    const rawOpds = found.opdDiawasi
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s && s !== '-');
    if (rawOpds.length > 1) {
      const builtTargets: OpdTarget[] = rawOpds.map((opdName, idx) => {
        const m = masterOpd.find((o) => o.nama.toLowerCase() === opdName.toLowerCase());
        return {
          id: `tgt-pkpt-${Date.now()}-${idx}`,
          kategoriEntitas: m?.kategori || 'OPD',
          opdName: m?.nama || opdName,
          auditiName: m?.pimpinan || '-',
          tujuanSppd: m?.nama || opdName,
          alamat: m?.alamat || 'Kabupaten Sumedang',
        };
      });
      setFormExtraTargets(builtTargets);
      setFormOpdNama('');
    } else if (rawOpds.length === 1) {
      const firstOpd = rawOpds[0];
      const matchedOpd = masterOpd.find((o) => o.nama.toLowerCase() === firstOpd.toLowerCase());
      setFormExtraTargets([]);
      if (matchedOpd) {
        setFormKategori(matchedOpd.kategori);
        setFormOpdNama(matchedOpd.nama);
        setFormPimpinan(matchedOpd.pimpinan);
        setFormAlamat(matchedOpd.alamat);
      } else {
        setFormOpdNama(firstOpd);
      }
    }
    setFormDasar(found.dasarHukum || formDasar);
    setFormSasaran(found.tujuanStrategis || '');
    if (found.paguAnggaran > 0) {
      setFormBiaya(Math.min(found.paguAnggaran, 15000000));
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const combinedTargets: OpdTarget[] = [...formExtraTargets];
    if (formOpdNama.trim()) {
      const exists = combinedTargets.some(
        (t) => t.opdName.toLowerCase() === formOpdNama.trim().toLowerCase()
      );
      if (!exists) {
        const m = masterOpd.find(
          (o) => o.nama.toLowerCase() === formOpdNama.trim().toLowerCase()
        );
        combinedTargets.push({
          id: `tgt-rw-${Date.now()}`,
          kategoriEntitas: formKategori,
          opdName: formOpdNama.trim(),
          auditiName: formPimpinan.trim() || m?.pimpinan || '-',
          tujuanSppd: formOpdNama.trim(),
          alamat: formAlamat.trim() || m?.alamat || 'Kabupaten Sumedang',
        });
      }
    }
    if (!formJudul.trim() || combinedTargets.length === 0) {
      showToast('Judul Pengawasan dan minimal 1 Objek Auditi wajib diisi.', 'danger');
      return;
    }
    if (formDikecualikan && !formAlasanPengecualian.trim()) {
      showToast('Alasan pengecualian PIA wajib diisi jika opsi dikecualikan aktif.', 'danger');
      return;
    }

    const joinedOpdNama = combinedTargets.map((t) => t.opdName).join(', ');
    const primaryTarget = combinedTargets[0];
    const effectiveIrban = !isAdmin && activeUser.irban ? activeUser.irban : formIrban;
    const linkedPkpt = pkptItems.find((p) => p.id === selectedPkptId);
    const kodeRanwas = makeNextRanwasCode(ranwasItems, formTahun);
    const seqNum = kodeRanwas.split('-')[2] || '001';
    const irbanPj = masterPenanggungJawab.find(
      (pj) => pj.aktif && pj.nama.toLowerCase() === effectiveIrban.toLowerCase()
    );
    const defaultKt =
      masterPegawai.find((p) => p.aktif && p.jabatan.toLowerCase().includes('muda'))?.nama ||
      activeUser.name;
    const todayIso = new Date().toISOString().slice(0, 10);
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + Math.max(1, formHari));
    const endIso = endDate.toISOString().slice(0, 10);

    const created = addRanwasItem({
      kodeRanwas,
      tahun: formTahun,
      pkptProgramId: linkedPkpt?.id,
      pkptKode: linkedPkpt?.kodeProgram,
      judul: formJudul.trim(),
      jenisPenugasan: formJenis,
      irban: effectiveIrban,
      kategoriEntitas: primaryTarget.kategoriEntitas || formKategori,
      opdNama: joinedOpdNama,
      opdTargets: combinedTargets,
      pimpinanAuditi: primaryTarget.auditiName || '-',
      alamatAuditi: primaryTarget.alamat || 'Kabupaten Sumedang',
      penanggungJawab: settings.inspekturNama,
      pengendaliTeknis: irbanPj?.pejabatNama || '-',
      ketuaTim: defaultKt,
      status: formDikecualikan ? 'PIA_DISETUJUI' : 'DRAFT',
      updatedAt: new Date().toISOString(),
      pia: {
        sasaranStrategis: formSasaran.trim(),
        profilRisiko: 'Sedang',
        skorRisiko: 60,
        areaFokus: '',
        ruangLingkup: '',
        kriteriaEvaluasi: '',
        metodologi: '',
        kebutuhanSumberDaya: `1 PT, 1 KT, 1-2 AT selama ${formHari} hari kerja.`,
        estimasiHari: formHari,
        estimasiAnggaran: formBiaya,
        dikecualikan: formDikecualikan,
        alasanPengecualian: formAlasanPengecualian.trim(),
        lampiran: [],
        statusPia: formDikecualikan ? 'Dikecualikan' : 'Belum Diajukan',
      },
      dpp: {
        nomorDpp: `DPP/${settings.kodeKlasifikasiSp || '700.1'}/${seqNum}/ITDA/${formTahun}`,
        dasarPenugasan: formDasar.trim(),
        tujuanPengawasan: formSasaran.trim(),
        objekPengawasan: joinedOpdNama,
        lokasi: primaryTarget.alamat || 'Kabupaten Sumedang',
        periodeMulai: todayIso,
        periodeSelesai: endIso,
        susunanTim: [],
        biayaOperasional: formBiaya,
        versiRevisi: 1,
        catatanRevisi: 'Draft awal DPP',
        alatAngkutan: 'Kendaraan Dinas',
      },
      programKerja: [],
      reviewNotes: [],
      auditTrail: [
        {
          id: `aud-rw-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actor: activeUser.name,
          role: activeUser.roleLabel,
          aksi: 'Registrasi Ranwas',
          detail: `Membuat ${kodeRanwas}${linkedPkpt ? ` tertaut ${linkedPkpt.kodeProgram}` : ''}.`,
        },
      ],
    });

    setCreateModalOpen(false);
    setActivePlanId(created.id);
    setActiveTab(formDikecualikan ? 'dpp' : 'pia');
  };

  const handleHeaderExport = async (kind: RanwasDocKind) => {
    if (!activePlan) return;
    setExportingKind(kind);
    try {
      const matchedTemplate =
        kind === 'PIA'
          ? docTemplates.find((t) => t.index === 9)
          : kind === 'DPP'
          ? docTemplates.find((t) => t.index === 10)
          : undefined;
      const fileName = await exportRanwasDocx(
        activePlan,
        kind,
        settings,
        masterPenanggungJawab,
        matchedTemplate
      );
      showToast(`Dokumen ${kind} (${fileName}) berhasil diunduh.`, 'success');
    } catch {
      showToast(`Gagal mengekspor dokumen ${kind}.`, 'danger');
    } finally {
      setExportingKind(null);
    }
  };

  // WORKSPACE DETAIL VIEW
  if (activePlan) {
    return (
      <div className="space-y-5">
        {/* Top Workspace Header */}
        <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setActivePlanId(null)}
                className="inline-flex items-center gap-1.5 font-label text-label-sm text-primary hover:underline"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden={true} />
                Kembali ke Daftar Ranwas
              </button>

              <div className="flex flex-wrap items-center gap-2 font-body text-body-xs text-on-surface-variant tabular-nums">
                <span className="font-label text-label-sm text-on-surface">
                  {activePlan.kodeRanwas}
                </span>
                <span aria-hidden="true">·</span>
                <span>TA {activePlan.tahun}</span>
                {activePlan.pkptKode && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>PKPT {activePlan.pkptKode}</span>
                  </>
                )}
                {activePlan.convertedNomorRegister && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-label text-success">
                      Register {activePlan.convertedNomorRegister}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <RanwasStatusBadge status={activePlan.status} />
              </div>

              <h2 className="font-headline text-headline-sm text-on-surface">
                {activePlan.judul}
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                {activePlan.jenisPenugasan} · {activePlan.irban} · Objek Auditi:{' '}
                <strong className="text-on-surface">{activePlan.opdNama}</strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {(['PIA', 'DPP', 'PKP'] as RanwasDocKind[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  disabled={exportingKind === kind}
                  onClick={() => handleHeaderExport(kind)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-outline bg-background hover:bg-hover-tint font-label text-label-xs text-on-surface whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden={true} />
                  {kind} (.docx)
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 5-Stage Stepper */}
        <RanwasWorkflowStepper
          plan={activePlan}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
        />

        {/* Workspace Tab Navigation */}
        <div className="bg-surface border border-outline rounded-xl p-1.5 flex flex-wrap gap-1 shadow-sm">
          {(
            [
              { id: 'pia', label: '1. PIA (Identifikasi Awal)' },
              { id: 'dpp', label: '2. DPP (Desain & Tim)' },
              {
                id: 'pkp',
                label: `3. Program Kerja (${activePlan.programKerja.length})`,
              },
              { id: 'reviu', label: '4. Reviu, Checklist & Konversi SPT' },
              { id: 'riwayat', label: `5. Riwayat Audit (${activePlan.auditTrail.length})` },
            ] as { id: RanwasTabKey; label: string }[]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-lg font-label text-label-sm transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:bg-hover-tint hover:text-on-surface'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        {activeTab === 'pia' && (
          <PiaTab plan={activePlan} onNextTab={() => setActiveTab('dpp')} />
        )}
        {activeTab === 'dpp' && (
          <DppTab
            plan={activePlan}
            onJumpToPia={() => setActiveTab('pia')}
            onNextTab={() => setActiveTab('reviu')}
          />
        )}
        {activeTab === 'pkp' && <WorkProgramTab plan={activePlan} />}
        {activeTab === 'reviu' && <ReviewTab plan={activePlan} />}
        {activeTab === 'riwayat' && <HistoryTab plan={activePlan} />}
      </div>
    );
  }

  // LIST VIEW
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-surface border border-outline rounded-xl p-5 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-primary" aria-hidden={true} />
            <h2 className="font-headline text-headline-sm text-on-surface">
              Perencanaan Pengawasan (Ranwas)
            </h2>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant max-w-3xl">
            Alur perencanaan pengawasan terpadu dari Pengkajian &amp; Identifikasi Awal (PIA), Desain Perencanaan Pengawasan (DPP), Program Kerja Pengawasan (PKP), Supervisi, hingga Konversi menjadi Usulan / SPT.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-on-primary font-label text-label-sm hover:opacity-95 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden={true} />
          Registrasi Ranwas Baru
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface border border-outline rounded-xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="font-body text-body-xs text-on-surface-variant">Total Rencana</p>
            <p className="font-headline text-headline-md text-on-surface tabular-nums mt-0.5">
              {kpis.total}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center">
            <Layers className="w-5 h-5" aria-hidden={true} />
          </div>
        </div>

        <div className="bg-surface border border-outline rounded-xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="font-body text-body-xs text-on-surface-variant">Tahap PIA / Revisi</p>
            <p className="font-headline text-headline-md text-on-surface tabular-nums mt-0.5">
              {kpis.piaStage}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-warning-container text-on-warning-container flex items-center justify-center">
            <Clock className="w-5 h-5" aria-hidden={true} />
          </div>
        </div>

        <div className="bg-surface border border-outline rounded-xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="font-body text-body-xs text-on-surface-variant">
              Proses DPP, PKP &amp; Reviu
            </p>
            <p className="font-headline text-headline-md text-on-surface tabular-nums mt-0.5">
              {kpis.reviewStage}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-accent-cyan-container text-on-accent-cyan-container flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" aria-hidden={true} />
          </div>
        </div>

        <div className="bg-surface border border-outline rounded-xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <p className="font-body text-body-xs text-on-surface-variant">
              Siap &amp; Terbit Usulan SPT
            </p>
            <p className="font-headline text-headline-md text-success tabular-nums mt-0.5">
              {kpis.readyOrSpt}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-success-container text-on-success-container flex items-center justify-center">
            <FileOutput className="w-5 h-5" aria-hidden={true} />
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-surface border border-outline rounded-xl p-4 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-5 relative">
          <Search
            className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden={true}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari kode Ranwas, PKPT, judul, atau OPD..."
            className="w-full rounded-lg border border-outline bg-background pl-9 pr-3 py-2 font-body text-body-sm text-on-surface"
          />
        </div>

        <div className="md:col-span-2">
          {isAdmin ? (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              aria-label="Filter Tahun Anggaran"
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            >
              <option value="ALL">Semua Tahun</option>
              {yearOptions.map((y) => (
                <option key={y} value={String(y)}>
                  TA {y}
                </option>
              ))}
            </select>
          ) : (
            <div className="rounded-lg border border-outline bg-background px-3 py-2 font-label text-label-sm text-on-surface flex items-center gap-1.5 tabular-nums">
              <Calendar className="w-4 h-4 text-primary shrink-0" aria-hidden={true} />
              TA Aktif: {tahunAnggaran}
            </div>
          )}
        </div>

        <div className="md:col-span-2">
          {isIrbanScoped ? (
            <div className="rounded-lg border border-outline bg-background px-3 py-2 font-label text-label-sm text-on-surface truncate">
              Wilayah: {activeUser.irban}
            </div>
          ) : (
            <select
              value={irbanFilter}
              onChange={(e) => setIrbanFilter(e.target.value)}
              aria-label="Filter Wilayah Irban"
              className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
            >
              <option value="">Seluruh Wilayah</option>
              {IRBAN_OPTIONS.map((ir) => (
                <option key={ir} value={ir}>
                  {ir}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="md:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter Tahap Status"
            className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
          >
            <option value="">Semua Status Ranwas</option>
            {(Object.keys(RANWAS_STATUS_META) as RanwasStatus[]).map((st) => (
              <option key={st} value={st}>
                {RANWAS_STATUS_META[st].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Plans Table */}
      <div className="bg-surface border border-outline rounded-xl overflow-hidden shadow-sm">
        {filteredPlans.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <ClipboardCheck
              className="w-10 h-10 text-on-surface-variant mx-auto"
              aria-hidden={true}
            />
            <div className="space-y-1">
              <p className="font-headline text-title-md text-on-surface">
                Tidak Ada Rencana Pengawasan Ditemukan
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Sesuaikan filter pencarian atau klik Registrasi Ranwas Baru untuk membuat perencanaan pengawasan.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
            >
              <Plus className="w-4 h-4" aria-hidden={true} />
              Registrasi Ranwas Baru
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-navy-header text-on-navy-header">
                  <th className="px-4 py-3 font-label text-label-xs uppercase tracking-wide">
                    Kode &amp; PKPT
                  </th>
                  <th className="px-4 py-3 font-label text-label-xs uppercase tracking-wide">
                    Judul Rencana Pengawasan
                  </th>
                  <th className="px-4 py-3 font-label text-label-xs uppercase tracking-wide">
                    Objek &amp; Irban
                  </th>
                  <th className="px-4 py-3 font-label text-label-xs uppercase tracking-wide">
                    Status &amp; Risiko
                  </th>
                  <th className="px-4 py-3 font-label text-label-xs uppercase tracking-wide">
                    Kesiapan
                  </th>
                  <th className="px-4 py-3 font-label text-label-xs uppercase tracking-wide text-right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {filteredPlans.map((plan) => {
                  const chk = computeRanwasChecklist(plan);
                  return (
                    <tr key={plan.id} className="hover:bg-hover-tint align-top">
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <p className="font-label text-label-sm text-on-surface tabular-nums">
                          {plan.kodeRanwas}
                        </p>
                        <p className="font-body text-body-xs text-on-surface-variant tabular-nums">
                          TA {plan.tahun} {plan.pkptKode ? `· ${plan.pkptKode}` : '· Non-PKPT'}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 max-w-md space-y-1">
                        <p className="font-label text-label-sm text-on-surface">{plan.judul}</p>
                        <p className="font-body text-body-xs text-on-surface-variant tabular-nums">
                          {plan.jenisPenugasan} · {plan.programKerja.length} langkah PKP ·{' '}
                          {formatRupiah(plan.dpp.biayaOperasional || plan.pia.estimasiAnggaran)}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <p className="font-body text-body-sm text-on-surface">{plan.opdNama}</p>
                        <p className="font-body text-body-xs text-on-surface-variant">
                          {plan.irban} · KT: {plan.ketuaTim || '-'}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap space-y-1.5">
                        <div>
                          <RanwasStatusBadge status={plan.status} />
                        </div>
                        <p className="font-body text-body-xs text-on-surface-variant tabular-nums">
                          {plan.pia.dikecualikan
                            ? 'PIA Dikecualikan'
                            : `Risiko ${plan.pia.profilRisiko} (${plan.pia.skorRisiko}/100)`}
                        </p>
                        {plan.convertedNomorRegister && (
                          <p className="font-label text-label-xs text-success tabular-nums">
                            {plan.convertedNomorRegister}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="w-28 space-y-1">
                          <div className="flex items-center justify-between font-body text-body-xs tabular-nums">
                            <span className="text-on-surface-variant">
                              {chk.passedCount}/{chk.totalCount}
                            </span>
                            <span className="font-label text-on-surface">{chk.percent}%</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-surface-variant overflow-hidden">
                            <div
                              className={`h-full ${
                                chk.percent === 100 ? 'bg-success' : 'bg-primary'
                              }`}
                              style={{ width: `${chk.percent}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActivePlanId(plan.id);
                              setActiveTab('pia');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-on-primary font-label text-label-xs hover:opacity-95 whitespace-nowrap"
                          >
                            <FolderOpen className="w-3.5 h-3.5" aria-hidden={true} />
                            Buka
                          </button>
                          {isAdmin && plan.status !== 'TERBIT_SPT' && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(plan)}
                              aria-label={`Hapus ${plan.kodeRanwas}`}
                              className="p-1.5 rounded-lg border border-outline text-danger hover:bg-danger-container/50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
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

      {/* Create Modal */}
      {createModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ranwas-create-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-outline rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-xl">
            <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
              <div>
                <h3
                  id="ranwas-create-title"
                  className="font-headline text-title-lg text-on-surface"
                >
                  Registrasi Perencanaan Pengawasan (Ranwas) Baru
                </h3>
                <p className="font-body text-body-xs text-on-surface-variant">
                  Tautkan ke Program Kerja (PKPT) untuk mengisi otomatis, atau isi manual untuk penugasan khusus.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-hover-tint text-on-surface-variant"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreateSubmit}
              className="p-5 overflow-y-auto space-y-4 flex-1"
            >
              <div>
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Tautkan Program PKPT (Opsional)
                </label>
                <select
                  value={selectedPkptId}
                  onChange={(e) => handleSelectPkpt(e.target.value)}
                  className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
                >
                  <option value="">-- Penugasan Mandiri / Non-PKPT --</option>
                  {scopedPkptOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.kodeProgram} · TA {p.tahun}] {p.namaAktivitas || p.judulProgram}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-label text-label-sm text-on-surface mb-1">
                    Tahun Anggaran
                  </label>
                  {isAdmin ? (
                    <select
                      value={formTahun}
                      onChange={(e) => setFormTahun(Number(e.target.value))}
                      className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      readOnly
                      value={String(formTahun)}
                      className="w-full rounded-lg border border-outline bg-surface-variant px-3 py-2 font-body text-body-sm text-on-surface tabular-nums"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-label text-label-sm text-on-surface mb-1">
                    Jenis Pengawasan
                  </label>
                  <select
                    value={formJenis}
                    onChange={(e) => setFormJenis(e.target.value)}
                    className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
                  >
                    {masterJenisPengawasan
                      .filter((j) => j.aktif)
                      .map((j) => (
                        <option key={j.id} value={j.nama}>
                          {j.nama}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block font-label text-label-sm text-on-surface mb-1">
                    Wilayah Pelaksana (Irban)
                  </label>
                  {!isAdmin && activeUser.irban ? (
                    <input
                      type="text"
                      readOnly
                      value={activeUser.irban}
                      className="w-full rounded-lg border border-outline bg-surface-variant px-3 py-2 font-body text-body-sm text-on-surface"
                    />
                  ) : (
                    <select
                      value={formIrban}
                      onChange={(e) => setFormIrban(e.target.value as IrbanCode)}
                      className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
                    >
                      {IRBAN_OPTIONS.map((ir) => (
                        <option key={ir} value={ir}>
                          {ir}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Judul Rencana Pengawasan <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formJudul}
                  onChange={(e) => setFormJudul(e.target.value)}
                  placeholder="Contoh: Audit Ketaatan Pengelolaan Dana BOS Dinas Pendidikan"
                  className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-sm text-on-surface mb-1">
                    Jenis Entitas Auditi
                  </label>
                  <select
                    value={formKategori}
                    onChange={(e) => {
                      setFormKategori(e.target.value as AuditiCategory);
                      setFormOpdNama('');
                    }}
                    className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
                  >
                    {AUDITI_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-label text-label-sm text-on-surface mb-1">
                    Objek Sasaran ({formKategori}) <span className="text-danger">*</span>
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      list="ranwas-opd-list"
                      required={formExtraTargets.length === 0}
                      value={formOpdNama}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormOpdNama(val);
                        const found = opdByCategory.find(
                          (o) => o.nama.toLowerCase() === val.toLowerCase()
                        );
                        if (found) {
                          setFormPimpinan(found.pimpinan);
                          setFormAlamat(found.alamat);
                        }
                      }}
                      placeholder={`Ketik atau pilih ${formKategori}...`}
                      className="flex-1 rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
                    />
                    <button
                      type="button"
                      onClick={handleAddTargetToModal}
                      title="Tambahkan ke daftar objek sasaran (untuk > 1 objek)"
                      className="px-3 py-2 rounded-lg border border-outline bg-surface text-primary hover:bg-hover-tint font-label text-label-xs whitespace-nowrap"
                    >
                      + Tambah
                    </button>
                  </div>
                  <datalist id="ranwas-opd-list">
                    {opdByCategory.map((o) => (
                      <option key={o.id} value={o.nama} />
                    ))}
                  </datalist>
                </div>
              </div>

              {formExtraTargets.length > 0 && (
                <div className="rounded-lg border border-outline bg-background p-3 space-y-1.5">
                  <div className="font-label text-label-xs text-on-surface-variant uppercase">
                    Daftar Objek Sasaran Terpilih ({formExtraTargets.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {formExtraTargets.map((tgt) => (
                      <span
                        key={tgt.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-outline bg-surface text-xs text-on-surface"
                      >
                        <span>
                          [{tgt.kategoriEntitas}] {tgt.opdName}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setFormExtraTargets((prev) => prev.filter((item) => item.id !== tgt.id))
                          }
                          aria-label={`Hapus ${tgt.opdName}`}
                          className="text-danger hover:opacity-80"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-sm text-on-surface mb-1">
                    Dasar Penugasan Awal
                  </label>
                  <input
                    type="text"
                    value={formDasar}
                    onChange={(e) => setFormDasar(e.target.value)}
                    className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-label text-label-sm text-on-surface mb-1">
                      Estimasi Hari
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={formHari}
                      onChange={(e) => setFormHari(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-sm text-on-surface mb-1">
                      Estimasi Biaya (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={formBiaya}
                      onChange={(e) => setFormBiaya(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Sasaran Strategis / Tujuan Awal
                </label>
                <textarea
                  rows={2}
                  value={formSasaran}
                  onChange={(e) => setFormSasaran(e.target.value)}
                  placeholder="Ringkasan sasaran strategis pengawasan..."
                  className="w-full rounded-lg border border-outline bg-background px-3 py-2 font-body text-body-sm text-on-surface"
                />
              </div>

              <div className="rounded-lg border border-outline bg-background p-3.5 space-y-2">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formDikecualikan}
                    onChange={(e) => setFormDikecualikan(e.target.checked)}
                    className="w-4 h-4 rounded border-outline text-primary"
                  />
                  <span className="font-label text-label-sm text-on-surface">
                    Gunakan Pengecualian PIA (langsung ke tahap penyusunan DPP)
                  </span>
                </label>
                {formDikecualikan && (
                  <input
                    type="text"
                    value={formAlasanPengecualian}
                    onChange={(e) => setFormAlasanPengecualian(e.target.value)}
                    placeholder="Wajib isi alasan pengecualian PIA..."
                    className="w-full rounded-lg border border-outline bg-surface px-3 py-2 font-body text-body-sm text-on-surface"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-outline">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-outline bg-background font-label text-label-sm text-on-surface"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
                >
                  Buat &amp; Buka Workspace Ranwas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-outline rounded-xl w-full max-w-md p-5 shadow-xl space-y-4">
            <h3 className="font-headline text-title-lg text-on-surface">
              Hapus Rencana Pengawasan?
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              Anda akan menghapus <strong className="text-on-surface">{deleteTarget.kodeRanwas}</strong> ({deleteTarget.judul}). Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-outline bg-background font-label text-label-sm text-on-surface"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteRanwasItem(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-lg bg-danger text-on-danger font-label text-label-sm hover:opacity-95"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
