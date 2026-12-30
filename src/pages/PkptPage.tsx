import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  BookOpenCheck,
  Building2,
  CalendarRange,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Target,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { getTahunAnggaranOptions, useApipStore } from '../store/useApipStore';
import { PkptProgram, PkptStatus } from '../types';
import { formatRupiah } from '../utils/dateUtils';

const PKPT_STATUS_OPTIONS: PkptStatus[] = ['DRAFT', 'DITETAPKAN', 'BERJALAN', 'SELESAI'];

const STATUS_BADGE_MAP: Record<PkptStatus, { label: string; cls: string }> = {
  DRAFT: {
    label: 'DRAFT',
    cls: 'bg-warning-container text-on-warning-container',
  },
  DITETAPKAN: {
    label: 'DITETAPKAN',
    cls: 'bg-primary-container text-on-primary-container',
  },
  BERJALAN: {
    label: 'BERJALAN',
    cls: 'bg-accent-cyan-container text-on-accent-cyan-container',
  },
  SELESAI: {
    label: 'SELESAI',
    cls: 'bg-success-container text-on-success-container',
  },
};

const PELAKSANA_PRESETS = [
  'Irban Wilayah I',
  'Irban Wilayah II',
  'Irban Wilayah III',
  'Irban Akuntabilitas & RB',
  'Irban Khusus',
  'Sekretariat',
];

function normalizeStatus(raw: unknown): PkptStatus {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'DITETAPKAN' || s === 'BERJALAN' || s === 'SELESAI' || s === 'DRAFT') {
    return s;
  }
  return 'DRAFT';
}

function cleanCellText(raw: unknown): string {
  const val = String(raw ?? '').trim();
  if (val === "'-" || val === "'") return '-';
  return val;
}

function parseNumberSafe(raw: unknown, fallback = 0): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const cleaned = String(raw ?? '').replace(/[^0-9.-]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeHeaderKey(key: string): string {
  return key
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const EMPTY_FORM = (defaultYear: number): Omit<PkptProgram, 'id'> => ({
  kodeProgram: `PKPT-${defaultYear}-P01`,
  tahun: defaultYear,
  judulProgram: '',
  namaKegiatan: 'Penyelenggaraan Pengawasan Internal',
  namaSubKegiatan: '',
  namaAktivitas: '',
  pelaksanaIrban: 'Irban Wilayah I',
  opdDiawasi: '',
  paguAnggaran: 0,
  rencanaObjek: 1,
  sptTerbit: 0,
  dasarHukum: '',
  tujuanStrategis: '',
  status: 'DRAFT',
});

export const PkptPage: React.FC = () => {
  const {
    pkptItems,
    addPkptItem,
    updatePkptItem,
    deletePkptItem,
    importPkptItems,
    tahunAnggaran,
    settings,
    activeUser,
    hasPermission,
    showToast,
  } = useApipStore();

  const canManagePkpt =
    activeUser.role === 'Admin' ||
    activeUser.role === 'Inspektur' ||
    activeUser.role === 'Irban' ||
    activeUser.role === 'Pengendali Teknis' ||
    hasPermission('create_usulan');

  const [query, setQuery] = useState('');
  const [yearFilter, setYearFilter] = useState<string>(() =>
    pkptItems.some((item) => item.tahun === tahunAnggaran) ? String(tahunAnggaran) : 'ALL'
  );
  const [irbanFilter, setIrbanFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');

  const [detailItem, setDetailItem] = useState<PkptProgram | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<PkptProgram, 'id'>>(() => EMPTY_FORM(tahunAnggaran));
  const [deleteTarget, setDeleteTarget] = useState<PkptProgram | null>(null);

  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const availableYears = useMemo(() => {
    const set = new Set<number>(getTahunAnggaranOptions(settings, tahunAnggaran));
    pkptItems.forEach((p) => {
      if (Number.isFinite(p.tahun)) set.add(p.tahun);
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [pkptItems, settings, tahunAnggaran]);

  const pelaksanaOptions = useMemo(() => {
    const set = new Set<string>(PELAKSANA_PRESETS);
    pkptItems.forEach((p) => {
      if (p.pelaksanaIrban.trim()) set.add(p.pelaksanaIrban.trim());
    });
    return Array.from(set);
  }, [pkptItems]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pkptItems.filter((item) => {
      const matchYear = yearFilter === 'ALL' || item.tahun === Number(yearFilter);
      const matchIrban = !irbanFilter || item.pelaksanaIrban === irbanFilter;
      const matchStatus = !statusFilter || item.status === statusFilter;
      const matchQuery =
        !q ||
        `${item.kodeProgram} ${item.judulProgram} ${item.namaKegiatan} ${item.namaSubKegiatan} ${item.namaAktivitas} ${item.pelaksanaIrban} ${item.opdDiawasi} ${item.dasarHukum} ${item.tujuanStrategis}`
          .toLowerCase()
          .includes(q);
      return matchYear && matchIrban && matchStatus && matchQuery;
    });
  }, [irbanFilter, pkptItems, query, statusFilter, yearFilter]);

  const summary = useMemo(() => {
    const totalProgram = filteredItems.length;
    const totalPagu = filteredItems.reduce((acc, item) => acc + (item.paguAnggaran || 0), 0);
    const totalRencanaObjek = filteredItems.reduce((acc, item) => acc + (item.rencanaObjek || 0), 0);
    const totalSptTerbit = filteredItems.reduce((acc, item) => acc + (item.sptTerbit || 0), 0);
    const aktifCount = filteredItems.filter(
      (item) => item.status === 'BERJALAN' || item.status === 'DITETAPKAN'
    ).length;
    const realisasiPct =
      totalRencanaObjek > 0 ? Math.min(100, Math.round((totalSptTerbit / totalRencanaObjek) * 100)) : 0;
    return {
      totalProgram,
      totalPagu,
      totalRencanaObjek,
      totalSptTerbit,
      aktifCount,
      realisasiPct,
    };
  }, [filteredItems]);

  const openAddModal = () => {
    const targetYear = yearFilter !== 'ALL' ? Number(yearFilter) : tahunAnggaran;
    const nextNum = pkptItems.filter((p) => p.tahun === targetYear).length + 1;
    setEditingId(null);
    setForm({
      ...EMPTY_FORM(targetYear),
      kodeProgram: `PKPT-${targetYear}-P${String(nextNum).padStart(2, '0')}`,
    });
    setFormOpen(true);
  };

  const openEditModal = (item: PkptProgram) => {
    setEditingId(item.id);
    setForm({
      kodeProgram: item.kodeProgram,
      tahun: item.tahun,
      judulProgram: item.judulProgram,
      namaKegiatan: item.namaKegiatan,
      namaSubKegiatan: item.namaSubKegiatan,
      namaAktivitas: item.namaAktivitas,
      pelaksanaIrban: item.pelaksanaIrban,
      opdDiawasi: item.opdDiawasi,
      paguAnggaran: item.paguAnggaran,
      rencanaObjek: item.rencanaObjek,
      sptTerbit: item.sptTerbit,
      dasarHukum: item.dasarHukum,
      tujuanStrategis: item.tujuanStrategis,
      status: item.status,
    });
    setFormOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.kodeProgram.trim() || !form.judulProgram.trim()) {
      showToast('Kode Program dan Judul Program PKPT wajib diisi.', 'danger');
      return;
    }
    const cleanPayload: Omit<PkptProgram, 'id'> = {
      ...form,
      kodeProgram: form.kodeProgram.trim(),
      judulProgram: form.judulProgram.trim(),
      namaKegiatan: form.namaKegiatan.trim(),
      namaSubKegiatan: form.namaSubKegiatan.trim(),
      namaAktivitas: form.namaAktivitas.trim(),
      pelaksanaIrban: form.pelaksanaIrban.trim() || 'Irban Wilayah I',
      opdDiawasi: form.opdDiawasi.trim() || '-',
      paguAnggaran: Math.max(0, Number(form.paguAnggaran) || 0),
      rencanaObjek: Math.max(0, Math.trunc(Number(form.rencanaObjek) || 0)),
      sptTerbit: Math.max(0, Math.trunc(Number(form.sptTerbit) || 0)),
      dasarHukum: form.dasarHukum.trim(),
      tujuanStrategis: form.tujuanStrategis.trim(),
    };
    if (editingId) {
      updatePkptItem(editingId, cleanPayload);
    } else {
      addPkptItem(cleanPayload);
    }
    setFormOpen(false);
    setEditingId(null);
  };

  const handleExportCsv = () => {
    const headers = [
      'Kode Program',
      'Tahun',
      'Judul Program PKPT',
      'Nama Kegiatan',
      'Nama SubKegiatan',
      'Nama Aktivitas',
      'Pelaksana (Irban)',
      'Perangkat Daerah (OPD) yang Diawasi',
      'Alokasi Pagu Anggaran',
      'Rencana Objek',
      'SPT Terbit',
      'Dasar Hukum',
      'Tujuan Strategis',
      'Status',
    ];
    const escapeCsv = (val: string | number) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filteredItems.map((item) =>
      [
        item.kodeProgram,
        item.tahun,
        item.judulProgram,
        item.namaKegiatan,
        item.namaSubKegiatan,
        item.namaAktivitas,
        item.pelaksanaIrban,
        item.opdDiawasi,
        item.paguAnggaran,
        item.rencanaObjek,
        item.sptTerbit,
        item.dasarHukum,
        item.tujuanStrategis,
        item.status,
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pkpt_inspektorat_sumedang_${yearFilter === 'ALL' ? 'semua' : yearFilter}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`Berhasil mengekspor ${filteredItems.length} program PKPT ke CSV.`, 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        showToast('File tidak memiliki sheet data.', 'danger');
        return;
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], {
        defval: '',
      });
      if (rawRows.length === 0) {
        showToast('Tidak ditemukan baris data pada file yang diunggah.', 'danger');
        return;
      }

      const parsed: Omit<PkptProgram, 'id'>[] = [];
      rawRows.forEach((rawRow, idx) => {
        const mapped: Record<string, unknown> = {};
        Object.entries(rawRow).forEach(([k, v]) => {
          mapped[normalizeHeaderKey(k)] = v;
        });

        const kodeProgram = cleanCellText(mapped.kodeprogram || mapped.kode || `PKPT-${tahunAnggaran}-P${idx + 1}`);
        const judulProgram = cleanCellText(mapped.judulprogrampkpt || mapped.judulprogram || mapped.program);
        if (!judulProgram || judulProgram === '-') return;

        const tahun = parseNumberSafe(mapped.tahun, tahunAnggaran);
        parsed.push({
          kodeProgram,
          tahun: tahun >= 2000 && tahun <= 2100 ? Math.trunc(tahun) : tahunAnggaran,
          judulProgram,
          namaKegiatan: cleanCellText(mapped.namakegiatan || mapped.kegiatan),
          namaSubKegiatan: cleanCellText(mapped.namasubkegiatan || mapped.subkegiatan),
          namaAktivitas: cleanCellText(mapped.namaaktivitas || mapped.aktivitas),
          pelaksanaIrban: cleanCellText(mapped.pelaksanairban || mapped.pelaksana || mapped.irban) || 'Irban Wilayah I',
          opdDiawasi: cleanCellText(mapped.perangkatdaerahopdyangdiawasi || mapped.opdyangdiawasi || mapped.opd) || '-',
          paguAnggaran: Math.max(0, parseNumberSafe(mapped.alokasipaguanggaran || mapped.paguanggaran || mapped.pagu, 0)),
          rencanaObjek: Math.max(0, Math.trunc(parseNumberSafe(mapped.rencanaobjek, 0))),
          sptTerbit: Math.max(0, Math.trunc(parseNumberSafe(mapped.sptterbit, 0))),
          dasarHukum: cleanCellText(mapped.dasarhukum),
          tujuanStrategis: cleanCellText(mapped.tujuanstrategis),
          status: normalizeStatus(mapped.status),
        });
      });

      if (parsed.length === 0) {
        showToast('Format kolom CSV/Excel PKPT tidak sesuai atau kosong.', 'danger');
        return;
      }
      importPkptItems(parsed, importMode);
      setYearFilter('ALL');
    } catch (err) {
      console.error('Import PKPT error:', err);
      showToast('Gagal membaca file CSV/Excel PKPT.', 'danger');
    }
  };

  return (
    <div className="flex flex-col gap-section">
      {/* KPI Summary Bar */}
      <section
        aria-label="Ringkasan Program Kerja Pengawasan Tahunan"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md"
      >
        <article className="bg-surface rounded-lg border border-outline p-5 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
            <BookOpenCheck className="w-5 h-5" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-sm text-on-surface-variant uppercase">
              Program PKPT
            </div>
            <div className="font-headline text-headline-lg text-on-surface tabular-nums">
              {summary.totalProgram} Program
            </div>
            <div className="font-body text-[12px] text-on-surface-variant tabular-nums">
              {summary.aktifCount} ditetapkan / berjalan
            </div>
          </div>
        </article>

        <article className="bg-surface rounded-lg border border-outline p-5 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-sm text-on-surface-variant uppercase">
              Alokasi Pagu Anggaran
            </div>
            <div className="font-headline text-headline-md text-on-surface tabular-nums truncate">
              {formatRupiah(summary.totalPagu)}
            </div>
            <div className="font-body text-[12px] text-on-surface-variant">
              Total anggaran PKPT terfilter
            </div>
          </div>
        </article>

        <article className="bg-surface rounded-lg border border-outline p-5 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-accent-cyan-container text-on-accent-cyan-container flex items-center justify-center shrink-0">
            <Target className="w-5 h-5" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-sm text-on-surface-variant uppercase">
              Realisasi Objek &amp; SPT
            </div>
            <div className="font-headline text-headline-lg text-on-surface tabular-nums">
              {summary.totalSptTerbit} / {summary.totalRencanaObjek}
            </div>
            <div className="font-body text-[12px] text-on-surface-variant tabular-nums">
              {summary.realisasiPct}% SPT terbit terhadap rencana objek
            </div>
          </div>
        </article>

        <article className="bg-surface rounded-lg border border-outline p-5 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-accent-purple-container text-on-accent-purple-container flex items-center justify-center shrink-0">
            <CalendarRange className="w-5 h-5" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-sm text-on-surface-variant uppercase">
              Cakupan Tahun Data
            </div>
            <div className="font-headline text-headline-lg text-on-surface tabular-nums">
              {yearFilter === 'ALL' ? 'Semua Tahun' : `TA ${yearFilter}`}
            </div>
            <div className="font-body text-[12px] text-on-surface-variant tabular-nums">
              TA Aktif Sistem: {tahunAnggaran}
            </div>
          </div>
        </article>
      </section>

      {/* Toolbar Filter, Impor/Ekspor & Tambah Program */}
      <section
        aria-label="Filter dan kontrol modul PKPT"
        className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
            <div className="relative">
              <Search
                className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden={true}
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari kode, judul program, OPD, dasar hukum..."
                aria-label="Cari program PKPT"
                className="w-full h-10 pl-9 pr-3.5 rounded border border-outline bg-background text-on-surface placeholder:text-on-surface-variant font-body text-body-sm focus:border-primary focus:outline-none"
              />
            </div>

            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              aria-label="Filter tahun PKPT"
              className="h-10 px-3 rounded border border-outline bg-surface text-on-surface font-body text-body-sm focus:border-primary tabular-nums"
            >
              <option value="ALL">Semua Tahun ({pkptItems.length})</option>
              {availableYears.map((y) => (
                <option key={y} value={String(y)}>
                  Tahun {y} ({pkptItems.filter((p) => p.tahun === y).length})
                </option>
              ))}
            </select>

            <select
              value={irbanFilter}
              onChange={(e) => setIrbanFilter(e.target.value)}
              aria-label="Filter pelaksana Irban"
              className="h-10 px-3 rounded border border-outline bg-surface text-on-surface font-body text-body-sm focus:border-primary"
            >
              <option value="">Semua Pelaksana (Irban)</option>
              {pelaksanaOptions.map((pel) => (
                <option key={pel} value={pel}>
                  {pel}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter status PKPT"
              className="h-10 px-3 rounded border border-outline bg-surface text-on-surface font-body text-body-sm focus:border-primary"
            >
              <option value="">Semua Status</option>
              {PKPT_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm"
            >
              <Download className="w-4 h-4" aria-hidden={true} />
              <span>Ekspor CSV</span>
            </button>

            {canManagePkpt && (
              <>
                <div className="inline-flex items-center rounded border border-outline bg-background h-10 overflow-hidden">
                  <select
                    value={importMode}
                    onChange={(e) => setImportMode(e.target.value as 'append' | 'replace')}
                    aria-label="Mode impor CSV PKPT"
                    className="h-full px-2.5 bg-transparent border-r border-outline font-label text-[11px] text-on-surface-variant focus:outline-none"
                  >
                    <option value="append">Gabung</option>
                    <option value="replace">Ganti Semua</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 h-full px-3 text-on-surface hover:bg-hover-tint font-label text-label-sm"
                  >
                    <Upload className="w-4 h-4 text-primary" aria-hidden={true} />
                    <span>Impor CSV/Excel</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                </div>

                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded bg-primary text-on-primary hover:opacity-95 font-label text-label-sm shadow-sm"
                >
                  <Plus className="w-4 h-4" aria-hidden={true} />
                  <span>Tambah Program</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Tabel Daftar Program PKPT */}
        <div className="overflow-x-auto rounded-md border border-outline">
          <table className="w-full text-left border-collapse min-w-[1060px]">
            <thead className="bg-navy-header text-on-navy-header">
              <tr>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Kode &amp; Tahun
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Judul Program &amp; Aktivitas PKPT
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Pelaksana (Irban)
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  OPD yang Diawasi
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase text-right">
                  Pagu Anggaran
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase text-center">
                  Objek / SPT
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase text-right">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline bg-surface">
              {filteredItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center font-body text-body-sm text-on-surface-variant"
                  >
                    <div className="flex flex-col items-center gap-2">
                      <FileSpreadsheet className="w-8 h-8 text-on-surface-variant/50" />
                      <span>Tidak ada data program PKPT yang sesuai dengan filter saat ini.</span>
                      {yearFilter !== 'ALL' && pkptItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setYearFilter('ALL')}
                          className="font-label text-label-sm text-primary hover:underline"
                        >
                          Tampilkan seluruh tahun ({pkptItems.length} program)
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const statusCfg = STATUS_BADGE_MAP[item.status] || STATUS_BADGE_MAP.DRAFT;
                  const pct =
                    item.rencanaObjek > 0
                      ? Math.min(100, Math.round((item.sptTerbit / item.rencanaObjek) * 100))
                      : 0;
                  return (
                    <tr key={item.id} className="hover:bg-hover-tint transition-colors align-top">
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-mono text-mono-sm text-primary tabular-nums">
                          {item.kodeProgram}
                        </div>
                        <div className="font-label text-[11px] text-on-surface-variant tabular-nums mt-0.5">
                          TA {item.tahun}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 max-w-md">
                        <div className="font-title text-title-md text-on-surface">
                          {item.judulProgram}
                        </div>
                        <div className="font-body text-[12px] text-on-surface-variant mt-1">
                          {item.namaKegiatan} • {item.namaSubKegiatan}
                        </div>
                        <div className="font-body text-[12px] text-primary mt-0.5">
                          Aktivitas: {item.namaAktivitas}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-on-surface whitespace-nowrap">
                        {item.pelaksanaIrban}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-on-surface-variant max-w-[220px]">
                        <div className="inline-flex items-start gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" aria-hidden={true} />
                          <span>{item.opdDiawasi || '-'}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-label text-label-sm text-on-surface tabular-nums whitespace-nowrap">
                        {formatRupiah(item.paguAnggaran)}
                      </td>
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        <div className="font-label text-label-sm text-on-surface tabular-nums">
                          {item.sptTerbit} / {item.rencanaObjek}
                        </div>
                        <div className="w-20 h-1.5 rounded-full bg-background mx-auto mt-1 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-[11px] ${statusCfg.cls}`}
                        >
                          {statusCfg.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailItem(item)}
                            title="Lihat rincian dasar hukum & tujuan strategis"
                            aria-label={`Detail ${item.kodeProgram}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                          >
                            <Eye className="w-4 h-4" aria-hidden={true} />
                          </button>
                          {canManagePkpt && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                title="Edit program PKPT"
                                aria-label={`Edit ${item.kodeProgram}`}
                                className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-on-surface hover:bg-hover-tint"
                              >
                                <Pencil className="w-4 h-4" aria-hidden={true} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                title="Hapus program PKPT"
                                aria-label={`Hapus ${item.kodeProgram}`}
                                className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-danger hover:bg-danger-container"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden={true} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Detail Program PKPT */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Detail ${detailItem.kodeProgram}`}
        >
          <div className="w-full max-w-2xl rounded-lg bg-surface border border-outline shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-outline flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-mono-sm text-primary tabular-nums">
                    {detailItem.kodeProgram}
                  </span>
                  <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                    • TA {detailItem.tahun}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-label text-[11px] ${
                      (STATUS_BADGE_MAP[detailItem.status] || STATUS_BADGE_MAP.DRAFT).cls
                    }`}
                  >
                    {detailItem.status}
                  </span>
                </div>
                <h2 className="font-headline text-headline-md text-on-surface">
                  {detailItem.judulProgram}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                aria-label="Tutup detail PKPT"
                className="p-1.5 rounded hover:bg-hover-tint text-on-surface-variant"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4 text-body-sm">
              <div>
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Nama Kegiatan
                </div>
                <div className="text-on-surface mt-0.5">{detailItem.namaKegiatan || '-'}</div>
              </div>
              <div>
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Nama SubKegiatan
                </div>
                <div className="text-on-surface mt-0.5">{detailItem.namaSubKegiatan || '-'}</div>
              </div>
              <div className="sm:col-span-2">
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Nama Aktivitas
                </div>
                <div className="text-on-surface font-medium mt-0.5">
                  {detailItem.namaAktivitas || '-'}
                </div>
              </div>
              <div>
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Pelaksana (Irban)
                </div>
                <div className="text-on-surface mt-0.5">{detailItem.pelaksanaIrban}</div>
              </div>
              <div>
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  OPD yang Diawasi
                </div>
                <div className="text-on-surface mt-0.5">{detailItem.opdDiawasi || '-'}</div>
              </div>
              <div>
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Alokasi Pagu Anggaran
                </div>
                <div className="text-on-surface font-semibold tabular-nums mt-0.5">
                  {formatRupiah(detailItem.paguAnggaran)}
                </div>
              </div>
              <div>
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Rencana Objek &amp; SPT Terbit
                </div>
                <div className="text-on-surface tabular-nums mt-0.5">
                  {detailItem.sptTerbit} SPT terbit dari {detailItem.rencanaObjek} rencana objek
                </div>
              </div>
              <div className="sm:col-span-2">
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Dasar Hukum
                </div>
                <div className="text-on-surface mt-0.5">{detailItem.dasarHukum || '-'}</div>
              </div>
              <div className="sm:col-span-2">
                <div className="font-label text-label-sm text-on-surface-variant uppercase">
                  Tujuan Strategis
                </div>
                <div className="text-on-surface mt-0.5">{detailItem.tujuanStrategis || '-'}</div>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-outline bg-background flex justify-end gap-2">
              {canManagePkpt && (
                <button
                  type="button"
                  onClick={() => {
                    const target = detailItem;
                    setDetailItem(null);
                    openEditModal(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm"
                >
                  <Pencil className="w-4 h-4" />
                  <span>Edit Program</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Program PKPT */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? 'Edit Program PKPT' : 'Tambah Program PKPT'}
        >
          <form
            onSubmit={handleSaveForm}
            className="w-full max-w-3xl rounded-lg bg-surface border border-outline shadow-xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            <div className="px-6 py-4 border-b border-outline flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-on-surface">
                {editingId ? 'Edit Program PKPT' : 'Tambah Program PKPT Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Tutup form PKPT"
                className="p-1.5 rounded hover:bg-hover-tint text-on-surface-variant"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Kode Program *
                </label>
                <input
                  type="text"
                  required
                  value={form.kodeProgram}
                  onChange={(e) => setForm((f) => ({ ...f, kodeProgram: e.target.value }))}
                  className="w-full h-10 px-3 rounded border border-outline bg-background text-on-surface font-mono text-mono-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-sm text-on-surface mb-1">
                    Tahun *
                  </label>
                  <input
                    type="number"
                    required
                    min={2020}
                    max={2100}
                    value={form.tahun}
                    onChange={(e) => setForm((f) => ({ ...f, tahun: Number(e.target.value) }))}
                    className="w-full h-10 px-3 rounded border border-outline bg-background text-on-surface tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm text-on-surface mb-1">
                    Status *
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, status: e.target.value as PkptStatus }))
                    }
                    className="w-full h-10 px-3 rounded border border-outline bg-surface text-on-surface"
                  >
                    {PKPT_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Judul Program PKPT *
                </label>
                <input
                  type="text"
                  required
                  value={form.judulProgram}
                  onChange={(e) => setForm((f) => ({ ...f, judulProgram: e.target.value }))}
                  className="w-full h-10 px-3 rounded border border-outline bg-background text-on-surface"
                />
              </div>

              <div>
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Nama Kegiatan
                </label>
                <input
                  type="text"
                  value={form.namaKegiatan}
                  onChange={(e) => setForm((f) => ({ ...f, namaKegiatan: e.target.value }))}
                  className="w-full h-10 px-3 rounded border border-outline bg-background text-on-surface"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Nama SubKegiatan
                </label>
                <input
                  type="text"
                  value={form.namaSubKegiatan}
                  onChange={(e) => setForm((f) => ({ ...f, namaSubKegiatan: e.target.value }))}
                  className="w-full h-10 px-3 rounded border border-outline bg-background text-on-surface"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Nama Aktivitas
                </label>
                <input
                  type="text"
                  value={form.namaAktivitas}
                  onChange={(e) => setForm((f) => ({ ...f, namaAktivitas: e.target.value }))}
                  className="w-full h-10 px-3 rounded border border-outline bg-background text-on-surface"
                />
              </div>

              <div>
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Pelaksana (Irban)
                </label>
                <input
                  type="text"
                  list="pkpt-pelaksana-list"
                  value={form.pelaksanaIrban}
                  onChange={(e) => setForm((f) => ({ ...f, pelaksanaIrban: e.target.value }))}
                  className="w-full h-10 px-3 rounded border border-outline bg-background text-on-surface"
                />
                <datalist id="pkpt-pelaksana-list">
                  {pelaksanaOptions.map((pel) => (
                    <option key={pel} value={pel} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Perangkat Daerah (OPD) yang Diawasi
                </label>
                <input
                  type="text"
                  value={form.opdDiawasi}
                  onChange={(e) => setForm((f) => ({ ...f, opdDiawasi: e.target.value }))}
                  placeholder="Contoh: Dinas Kesehatan; Dinas Pendidikan"
                  className="w-full h-10 px-3 rounded border border-outline bg-background text-on-surface"
                />
              </div>

              <div>
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Alokasi Pagu Anggaran (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={form.paguAnggaran}
                  onChange={(e) => setForm((f) => ({ ...f, paguAnggaran: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded border border-outline bg-background text-on-surface tabular-nums"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-label-sm text-on-surface mb-1">
                    Rencana Objek
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.rencanaObjek}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, rencanaObjek: Number(e.target.value) }))
                    }
                    className="w-full h-10 px-3 rounded border border-outline bg-background text-on-surface tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-label text-label-sm text-on-surface mb-1">
                    SPT Terbit
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.sptTerbit}
                    onChange={(e) => setForm((f) => ({ ...f, sptTerbit: Number(e.target.value) }))}
                    className="w-full h-10 px-3 rounded border border-outline bg-background text-on-surface tabular-nums"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Dasar Hukum
                </label>
                <textarea
                  rows={2}
                  value={form.dasarHukum}
                  onChange={(e) => setForm((f) => ({ ...f, dasarHukum: e.target.value }))}
                  className="w-full px-3 py-2 rounded border border-outline bg-background text-on-surface"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-label text-label-sm text-on-surface mb-1">
                  Tujuan Strategis
                </label>
                <textarea
                  rows={2}
                  value={form.tujuanStrategis}
                  onChange={(e) => setForm((f) => ({ ...f, tujuanStrategis: e.target.value }))}
                  className="w-full px-3 py-2 rounded border border-outline bg-background text-on-surface"
                />
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-outline bg-background flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint font-label text-label-sm"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{editingId ? 'Simpan Perubahan' : 'Simpan Program PKPT'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi hapus program PKPT"
        >
          <div className="w-full max-w-md rounded-lg bg-surface border border-outline shadow-xl p-6 space-y-4">
            <h2 className="font-headline text-headline-md text-on-surface">Hapus Program PKPT?</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Anda yakin ingin menghapus <strong>{deleteTarget.kodeProgram}</strong> —{' '}
              {deleteTarget.judulProgram}?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded border border-outline bg-surface text-on-surface font-label text-label-sm"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  deletePkptItem(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded bg-danger text-on-danger font-label text-label-sm"
              >
                Hapus Program
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
