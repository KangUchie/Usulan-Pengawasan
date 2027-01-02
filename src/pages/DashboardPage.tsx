import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Briefcase,
  CheckCircle2,
  Eye,
  FileDown,
  FileSearch,
  FileSignature,
  FolderOpen,
  Pencil,
  Search,
  Stamp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApipStore } from '../store/useApipStore';
import {
  AUDITI_CATEGORIES,
  AuditiCategory,
  AssignmentRecord,
  IRBAN_OPTIONS,
} from '../types';
import { formatDateId } from '../utils/dateUtils';
import { inferCategoryFromName } from '../utils/masterDataImport';
import { getSpAlerts, SP_EXPIRING_SOON_DAYS } from '../utils/spDeadline';
import { SpDeadlineBadge } from '../components/SpDeadlineBadge';
import { StatusBadge } from '../components/StatusBadge';
import { filterListByIrban, normalizeIrbanName } from '../utils/irbanFilter';

const OBJECT_CATEGORY_COLORS: Record<AuditiCategory, string> = {
  Pemda: '#1E3A8A',
  OPD: '#2457D6',
  BUMD: '#7652D6',
  BLUD: '#20B8C4',
  Kelurahan: '#0EA5E9',
  Desa: '#18A66A',
  'BUM Desa': '#10B981',
  'BUM Desa Bersama': '#6366F1',
  KDKMP: '#EF4444',
  PAUD: '#F59E0B',
  'Sekolah Formal': '#EC4899',
  'Perorangan / Kelompok': '#8B5CF6',
};

interface DashboardPageProps {
  onInspect: (assignment: AssignmentRecord) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onInspect }) => {
  const {
    assignments,
    masterOpd,
    masterPenanggungJawab,
    tahunAnggaran,
    activeUser,
    setActiveRoute,
    canAccessRoute,
    openAssignmentForEdit,
    openAssignmentInGenerator,
  } = useApipStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredBar, setHoveredBar] = useState<string | null>(null);
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);
  const [irbanChartMode, setIrbanChartMode] = useState<'STACKED' | 'TOTAL'>('STACKED');
  const [showAllTableRows, setShowAllTableRows] = useState(false);

  const isPjScopedUser =
    activeUser.role !== 'Admin' &&
    activeUser.role !== 'Inspektur' &&
    Boolean(activeUser.irban);
  const [selectedPjFilter, setSelectedPjFilter] = useState<string>('ALL');
  const effectivePjFilter = isPjScopedUser ? activeUser.irban || 'ALL' : selectedPjFilter;

  const yearAssignments = useMemo(
    () =>
      filterListByIrban(
        assignments.filter((a) => a.tahunAnggaran === tahunAnggaran),
        activeUser
      ),
    [assignments, tahunAnggaran, activeUser]
  );

  const spAlerts = useMemo(() => getSpAlerts(yearAssignments), [yearAssignments]);
  const spExpiredCount = useMemo(
    () =>
      spAlerts.filter((item) => item.info.level === 'expired' || item.info.level === 'due-today')
        .length,
    [spAlerts]
  );
  const spSoonCount = spAlerts.length - spExpiredCount;

  const stats = useMemo(() => {
    const selesai = yearAssignments.filter((a) => a.status === 'Selesai').length;
    const diterbitkan = yearAssignments.filter((a) => a.status === 'Diterbitkan').length;
    const verifikasi = yearAssignments.filter(
      (a) => a.status === 'Verifikasi' || a.status === 'Diajukan'
    ).length;
    const persetujuan = yearAssignments.filter(
      (a) =>
        a.status === 'Menunggu Persetujuan' ||
        a.status === 'Menunggu Persetujuan Irban' ||
        a.status === 'Disetujui'
    ).length;
    const draftRevisi = yearAssignments.filter(
      (a) => a.status === 'Draft' || a.status === 'Dikembalikan'
    ).length;
    return {
      total: yearAssignments.length,
      selesai,
      diterbitkan,
      verifikasi,
      persetujuan,
      draftRevisi,
      irbanLabel: yearAssignments.filter((a) => a.status === 'Menunggu Persetujuan Irban').length,
      inspekturLabel: yearAssignments.filter((a) => a.status === 'Menunggu Persetujuan').length,
    };
  }, [yearAssignments]);

  const donutData = useMemo(() => {
    const totalCount =
      stats.selesai + stats.diterbitkan + stats.verifikasi + stats.persetujuan + stats.draftRevisi;
    const safeDenom = totalCount || 1;
    const items = [
      {
        label: 'Selesai',
        count: stats.selesai,
        pct: totalCount > 0 ? (stats.selesai / safeDenom) * 100 : 0,
        color: '#18A66A',
        dotClass: 'bg-success',
      },
      {
        label: 'Diterbitkan',
        count: stats.diterbitkan,
        pct: totalCount > 0 ? (stats.diterbitkan / safeDenom) * 100 : 0,
        color: '#2457D6',
        dotClass: 'bg-primary',
      },
      {
        label: 'Verifikasi',
        count: stats.verifikasi,
        pct: totalCount > 0 ? (stats.verifikasi / safeDenom) * 100 : 0,
        color: '#7652D6',
        dotClass: 'bg-accent-purple',
      },
      {
        label: 'Persetujuan',
        count: stats.persetujuan,
        pct: totalCount > 0 ? (stats.persetujuan / safeDenom) * 100 : 0,
        color: '#F59E0B',
        dotClass: 'bg-warning',
      },
      {
        label: 'Draft / Revisi',
        count: stats.draftRevisi,
        pct: totalCount > 0 ? (stats.draftRevisi / safeDenom) * 100 : 0,
        color: '#64748B',
        dotClass: 'bg-slate-500',
      },
    ];
    return items;
  }, [stats]);

  const nonZeroDonutSlices = useMemo(
    () => donutData.filter((d) => d.count > 0),
    [donutData]
  );

  const monthlyTrend = useMemo(() => {
    const palette = [
      { month: 'Jan', m: 1, color: '#2457D6' },
      { month: 'Feb', m: 2, color: '#18A66A' },
      { month: 'Mar', m: 3, color: '#7652D6' },
      { month: 'Apr', m: 4, color: '#F59E0B' },
      { month: 'Mei', m: 5, color: '#20B8C4' },
      { month: 'Jun', m: 6, color: '#3978E8' },
      { month: 'Jul', m: 7, color: '#2457D6' },
      { month: 'Agu', m: 8, color: '#18A66A' },
      { month: 'Sep', m: 9, color: '#7652D6' },
      { month: 'Okt', m: 10, color: '#F59E0B' },
      { month: 'Nov', m: 11, color: '#20B8C4' },
      { month: 'Des', m: 12, color: '#3978E8' },
    ];
    return palette.map((slot) => ({
      month: slot.month,
      color: slot.color,
      count: yearAssignments.filter((a) => {
        const d = a.tanggalMulai || a.tanggalPengajuan || '';
        const monthNum = parseInt(d.slice(5, 7), 10);
        return monthNum === slot.m;
      }).length,
    }));
  }, [yearAssignments]);
  const maxTrend = Math.max(...monthlyTrend.map((m) => m.count), 1);

  const pjOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: { value: string; label: string; shortLabel: string; pejabat?: string }[] = [];
    const addUnit = (name?: string, pejabat?: string) => {
      const clean = (name || '').trim();
      if (!clean || clean.toLowerCase() === 'inspektur' || seen.has(clean)) return;
      seen.add(clean);
      const isSekretariat = clean.toLowerCase() === 'sekretariat';
      const displayLabel = isSekretariat ? 'Sekretaris (Sekretariat)' : clean;
      const shortLabel = isSekretariat ? 'Sekretaris' : clean;
      list.push({ value: clean, label: displayLabel, shortLabel, pejabat });
    };
    IRBAN_OPTIONS.forEach((ir) => {
      const matched = masterPenanggungJawab.find(
        (pj) => pj.nama.trim().toLowerCase() === ir.toLowerCase()
      );
      addUnit(ir, matched?.pejabatNama);
    });
    masterPenanggungJawab.forEach((pj) => {
      if (pj.aktif) addUnit(pj.nama, pj.pejabatNama);
    });
    yearAssignments.forEach((a) => addUnit(a.irban));
    return list;
  }, [masterPenanggungJawab, yearAssignments]);

  const activePjInfo = useMemo(
    () =>
      effectivePjFilter !== 'ALL'
        ? pjOptions.find((p) => p.value === effectivePjFilter)
        : undefined,
    [effectivePjFilter, pjOptions]
  );

  const actionQueueAll = useMemo(() => {
    const priorityMap: Record<AssignmentRecord['status'], number> = {
      Dikembalikan: 1,
      'Menunggu Persetujuan Irban': 2,
      'Menunggu Persetujuan': 3,
      Diajukan: 4,
      Verifikasi: 5,
      Disetujui: 6,
      Draft: 7,
      Diterbitkan: 8,
      Selesai: 9,
    };
    return yearAssignments
      .filter((a) =>
        [
          'Menunggu Persetujuan',
          'Menunggu Persetujuan Irban',
          'Verifikasi',
          'Diajukan',
          'Dikembalikan',
          'Disetujui',
        ].includes(a.status)
      )
      .sort((a, b) => (priorityMap[a.status] || 99) - (priorityMap[b.status] || 99));
  }, [yearAssignments]);

  const scopedActionQueue = useMemo(() => {
    return effectivePjFilter === 'ALL'
      ? actionQueueAll
      : actionQueueAll.filter((a) => a.irban === effectivePjFilter);
  }, [actionQueueAll, effectivePjFilter]);

  const actionQueue = useMemo(() => scopedActionQueue.slice(0, 6), [scopedActionQueue]);

  const irbanChartData = useMemo(() => {
    const seen = new Set<string>();
    const unitNames: string[] = [];
    const addUnit = (name?: string) => {
      const clean = (name || '').trim();
      if (clean && clean.toLowerCase() !== 'inspektur' && !seen.has(clean)) {
        seen.add(clean);
        unitNames.push(clean);
      }
    };
    IRBAN_OPTIONS.forEach(addUnit);
    masterPenanggungJawab.forEach((pj) => {
      if (pj.aktif) addUnit(pj.nama);
    });
    yearAssignments.forEach((a) => addUnit(a.irban));

    const scopedNames = isPjScopedUser
      ? unitNames.filter(
          (u) => normalizeIrbanName(u) === normalizeIrbanName(activeUser.irban)
        )
      : unitNames;

    return scopedNames.map((irban) => {
      const list = yearAssignments.filter((a) => a.irban === irban);
      const selesai = list.filter((a) => a.status === 'Selesai').length;
      const berjalan = list.filter((a) => a.status === 'Diterbitkan').length;
      const proses = list.filter((a) =>
        [
          'Diajukan',
          'Verifikasi',
          'Menunggu Persetujuan Irban',
          'Menunggu Persetujuan',
          'Disetujui',
        ].includes(a.status)
      ).length;
      const draftRevisi = list.filter(
        (a) => a.status === 'Draft' || a.status === 'Dikembalikan'
      ).length;
      return {
        irban: irban === 'Sekretariat' ? 'Sekretaris' : irban,
        rawIrban: irban,
        Selesai: selesai,
        Berjalan: berjalan,
        Proses: proses,
        'Draft/Revisi': draftRevisi,
        Total: list.length,
        total: list.length,
      };
    });
  }, [yearAssignments, masterPenanggungJawab, isPjScopedUser, activeUser.irban]);

  const irbanTotals = useMemo(() => {
    const selesai = irbanChartData.reduce((acc, r) => acc + r.Selesai, 0);
    const berjalan = irbanChartData.reduce((acc, r) => acc + r.Berjalan, 0);
    const proses = irbanChartData.reduce((acc, r) => acc + r.Proses, 0);
    const draftRevisi = irbanChartData.reduce((acc, r) => acc + r['Draft/Revisi'], 0);
    return {
      selesai,
      berjalan,
      proses,
      draftRevisi,
      total: yearAssignments.length,
    };
  }, [yearAssignments.length, irbanChartData]);

  const masterCategoryByName = useMemo(() => {
    const map = new Map<string, AuditiCategory>();
    masterOpd.forEach((opd) => {
      const key = opd.nama.trim().toLowerCase().replace(/\s+/g, ' ');
      if (!map.has(key)) {
        map.set(key, opd.kategori);
      }
    });
    return map;
  }, [masterOpd]);

  const objectCategoryChartData = useMemo(() => {
    const counts = new Map<AuditiCategory, number>();
    const assignmentSets = new Map<AuditiCategory, Set<string>>();
    AUDITI_CATEGORIES.forEach((cat) => {
      counts.set(cat, 0);
      assignmentSets.set(cat, new Set<string>());
    });

    yearAssignments.forEach((asg) => {
      asg.opdTargets.forEach((target) => {
        const key = (target.opdName || '').trim().toLowerCase().replace(/\s+/g, ' ');
        const matched =
          target.kategoriEntitas ||
          masterCategoryByName.get(key) ||
          inferCategoryFromName(target.opdName || '');
        const category: AuditiCategory = AUDITI_CATEGORIES.includes(matched) ? matched : 'OPD';
        counts.set(category, (counts.get(category) || 0) + 1);
        assignmentSets.get(category)?.add(asg.id);
      });
    });

    return AUDITI_CATEGORIES.map((kategori) => ({
      kategori,
      jumlahObjek: counts.get(kategori) || 0,
      jumlahPenugasan: assignmentSets.get(kategori)?.size || 0,
      color: OBJECT_CATEGORY_COLORS[kategori],
    }));
  }, [yearAssignments, masterCategoryByName]);

  const totalObjekCounted = useMemo(
    () => objectCategoryChartData.reduce((acc, item) => acc + item.jumlahObjek, 0),
    [objectCategoryChartData]
  );

  const matchedTableRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return yearAssignments.filter((a) => {
      if (!q) return true;
      const opds = a.opdTargets.map((o) => o.opdName).join(' ');
      const ketua = a.team.find((m) => m.role.includes('Ketua'))?.name || '';
      return `${a.nomorRegister} ${a.namaPenugasan} ${opds} ${a.irban} ${ketua} ${a.status}`
        .toLowerCase()
        .includes(q);
    });
  }, [yearAssignments, searchQuery]);

  const filteredTableRows = useMemo(
    () => (showAllTableRows ? matchedTableRows : matchedTableRows.slice(0, 8)),
    [matchedTableRows, showAllTableRows]
  );

  const getQueueShortLabel = (status: AssignmentRecord['status']) => {
    if (status === 'Menunggu Persetujuan' || status === 'Menunggu Persetujuan Irban') {
      return { label: 'Persetujuan', cls: 'bg-warning-container text-on-warning-container' };
    }
    if (status === 'Verifikasi' || status === 'Diajukan') {
      return {
        label: 'Verifikasi',
        cls: 'bg-accent-purple-container text-on-accent-purple-container',
      };
    }
    if (status === 'Dikembalikan') {
      return { label: 'Dikembalikan', cls: 'bg-danger-container text-on-danger-container' };
    }
    return { label: 'Disetujui', cls: 'bg-success-container text-on-success-container' };
  };

  const getQueueSubtitle = (a: AssignmentRecord) => {
    const pjText = a.irban === 'Sekretariat' ? 'Sekretariat (Sekretaris)' : a.irban;
    if (a.status === 'Menunggu Persetujuan') return `${a.nomorRegister} • ${pjText} • Menunggu Inspektur`;
    if (a.status === 'Menunggu Persetujuan Irban') return `${a.nomorRegister} • ${pjText} • Menunggu Irban`;
    if (a.status === 'Verifikasi' || a.status === 'Diajukan') return `${a.nomorRegister} • ${pjText} • Verifikasi`;
    if (a.status === 'Dikembalikan') return `${a.nomorRegister} • ${pjText} • Perlu Revisi`;
    return `${a.nomorRegister} • ${pjText} • Siap Terbit SP`;
  };

  return (
    <div className="flex flex-col gap-section">
      {/* Peringatan Otomatis SP Mendekati / Lewat Batas Waktu */}
      {spAlerts.length > 0 && (
        <section
          aria-label="Pengingat otomatis batas waktu Surat Perintah"
          className={`rounded-lg border p-gutter-md flex flex-col gap-3 ${
            spExpiredCount > 0
              ? 'bg-danger-container/30 border-danger/45'
              : 'bg-warning-container/35 border-warning/50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${
                  spExpiredCount > 0
                    ? 'bg-danger text-on-danger'
                    : 'bg-warning text-on-warning'
                }`}
              >
                <AlertTriangle className="w-5 h-5" aria-hidden={true} />
              </div>
              <div>
                <h2 className="font-headline text-headline-sm text-on-surface">
                  PENGINGAT BATAS WAKTU SURAT PERINTAH (SP)
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                  {spExpiredCount > 0 && (
                    <span>
                      <strong className="text-on-danger-container">{spExpiredCount} SP</strong> lewat
                      / berakhir hari ini
                    </span>
                  )}
                  {spExpiredCount > 0 && spSoonCount > 0 && ' • '}
                  {spSoonCount > 0 && (
                    <span>
                      <strong className="text-on-warning-container">{spSoonCount} SP</strong> akan
                      berakhir dalam ≤ {SP_EXPIRING_SOON_DAYS} hari
                    </span>
                  )}
                </p>
              </div>
            </div>
            {canAccessRoute('monitoring') && (
              <button
                type="button"
                onClick={() => setActiveRoute('monitoring')}
                className="px-3.5 py-2 rounded bg-surface border border-outline text-on-surface hover:bg-hover-tint font-label text-label-sm whitespace-nowrap"
              >
                Pantau di Monitoring
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {spAlerts.slice(0, 3).map(({ assignment, info }) => (
              <button
                key={assignment.id}
                type="button"
                onClick={() => onInspect(assignment)}
                className="text-left rounded-md border border-outline bg-surface px-3.5 py-2.5 hover:bg-hover-tint transition-colors flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-primary tabular-nums truncate">
                    {assignment.nomorSp || assignment.nomorRegister}
                  </span>
                  <SpDeadlineBadge info={info} />
                </div>
                <div className="font-label text-label-sm text-on-surface truncate">
                  {assignment.namaPenugasan}
                </div>
                <div className="font-body text-[11px] text-on-surface-variant tabular-nums truncate">
                  {assignment.irban} • Selesai {formatDateId(assignment.tanggalSelesai)}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Baris 1: 5 Summary Cards */}
      <section
        aria-label="Ringkasan statistik penugasan"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-gutter-md items-stretch"
      >
        <button
          type="button"
          onClick={() => setActiveRoute('daftar')}
          className="text-left rounded-lg bg-primary text-on-primary p-5 shadow-sm flex items-center gap-4 hover:opacity-95 transition-opacity"
        >
          <div className="w-12 h-12 rounded-full bg-surface text-primary flex items-center justify-center shrink-0">
            <Briefcase className="w-6 h-6" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-sm uppercase opacity-90">Total Penugasan</div>
            <div className="font-display text-display-lg tabular-nums">{stats.total}</div>
            <div className="font-body text-body-sm opacity-90 tabular-nums">
              Tahun Anggaran {tahunAnggaran}
            </div>
          </div>
        </button>

        <button
          type="button"
          disabled={!canAccessRoute('verifikasi')}
          onClick={() => canAccessRoute('verifikasi') && setActiveRoute('verifikasi')}
          className={`text-left rounded-lg bg-success text-on-success p-5 shadow-sm flex items-center gap-4 transition-opacity ${
            canAccessRoute('verifikasi') ? 'hover:opacity-95 cursor-pointer' : 'cursor-default'
          }`}
        >
          <div className="w-12 h-12 rounded-full bg-surface text-on-success-container flex items-center justify-center shrink-0">
            <FileSearch className="w-6 h-6" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-sm uppercase">Menunggu Verifikasi</div>
            <div className="font-display text-display-lg tabular-nums">{stats.verifikasi}</div>
            <div className="font-body text-body-sm tabular-nums">
              {stats.total > 0
                ? `${((stats.verifikasi / stats.total) * 100).toFixed(1).replace('.', ',')}% dari total`
                : '0,0% dari total'}
            </div>
          </div>
        </button>

        <button
          type="button"
          disabled={!canAccessRoute('persetujuan-inspektur')}
          onClick={() =>
            canAccessRoute('persetujuan-inspektur') && setActiveRoute('persetujuan-inspektur')
          }
          className={`text-left rounded-lg bg-accent-purple text-on-accent-purple p-5 shadow-sm flex items-center gap-4 transition-opacity ${
            canAccessRoute('persetujuan-inspektur')
              ? 'hover:opacity-95 cursor-pointer'
              : 'cursor-default'
          }`}
        >
          <div className="w-12 h-12 rounded-full bg-surface text-accent-purple flex items-center justify-center shrink-0">
            <Stamp className="w-6 h-6" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-sm uppercase opacity-90">Menunggu Persetujuan</div>
            <div className="font-display text-display-lg tabular-nums">{stats.persetujuan}</div>
            <div className="font-body text-body-sm opacity-90 tabular-nums">
              {stats.irbanLabel} Irban • {stats.inspekturLabel} Inspektur
            </div>
          </div>
        </button>

        <button
          type="button"
          disabled={!canAccessRoute('generator')}
          onClick={() => canAccessRoute('generator') && setActiveRoute('generator')}
          className={`text-left rounded-lg bg-warning text-on-warning p-5 shadow-sm flex items-center gap-4 transition-opacity ${
            canAccessRoute('generator') ? 'hover:opacity-95 cursor-pointer' : 'cursor-default'
          }`}
        >
          <div className="w-12 h-12 rounded-full bg-surface text-on-warning-container flex items-center justify-center shrink-0">
            <FileSignature className="w-6 h-6" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-sm uppercase">Penugasan Diterbitkan</div>
            <div className="font-display text-display-lg tabular-nums">{stats.diterbitkan}</div>
            <div className="font-body text-body-sm tabular-nums">
              {stats.diterbitkan} SP aktif TA {tahunAnggaran}
            </div>
          </div>
        </button>

        <button
          type="button"
          disabled={!canAccessRoute('arsip')}
          onClick={() => canAccessRoute('arsip') && setActiveRoute('arsip')}
          className={`text-left rounded-lg bg-accent-cyan text-on-accent-cyan p-5 shadow-sm flex items-center gap-4 transition-opacity ${
            canAccessRoute('arsip') ? 'hover:opacity-95 cursor-pointer' : 'cursor-default'
          }`}
        >
          <div className="w-12 h-12 rounded-full bg-surface text-on-accent-cyan-container flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-sm uppercase">Penugasan Selesai</div>
            <div className="font-display text-display-lg tabular-nums">{stats.selesai}</div>
            <div className="font-body text-body-sm tabular-nums">
              {stats.total > 0
                ? `${((stats.selesai / stats.total) * 100).toFixed(1).replace('.', ',')}% terealisasi`
                : '0,0% terealisasi'}
            </div>
          </div>
        </button>
      </section>

      {/* Baris 2: 3 Area Visualisasi Informasi */}
      <section
        aria-label="Visualisasi analitik penugasan"
        className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch"
      >
        {/* Area 1: Pie Chart Komposisi Status (Recharts) */}
        <article className="lg:col-span-4 bg-surface text-on-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">KOMPOSISI STATUS</h2>
              <p className="font-body text-[12px] text-on-surface-variant tabular-nums">
                {stats.total} Penugasan • TA {tahunAnggaran}
              </p>
            </div>
            <span className="font-label text-label-sm text-primary tabular-nums whitespace-nowrap">
              TA {tahunAnggaran}
            </span>
          </header>

          <div className="flex flex-col sm:flex-row items-center gap-gutter-md my-auto">
            <div className="relative w-[184px] h-[184px] shrink-0 flex items-center justify-center">
              {nonZeroDonutSlices.length === 0 ? (
                <div className="flex flex-col items-center justify-center">
                  <PieChart width={184} height={184}>
                    <Pie
                      data={[{ label: 'Belum ada data', count: 1 }]}
                      dataKey="count"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={76}
                      stroke="none"
                      fill="var(--color-outline)"
                      fillOpacity={0.35}
                      isAnimationActive={false}
                    />
                  </PieChart>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                    <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                      0
                    </span>
                    <span className="font-label text-[10px] text-on-surface-variant uppercase">
                      TA {tahunAnggaran}
                    </span>
                  </div>
                </div>
              ) : (
                <PieChart width={184} height={184}>
                  <Pie
                    data={nonZeroDonutSlices}
                    dataKey="count"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={0}
                    outerRadius={80}
                    paddingAngle={nonZeroDonutSlices.length > 1 ? 1.5 : 0}
                    stroke="var(--color-surface)"
                    strokeWidth={2}
                    isAnimationActive={false}
                    labelLine={false}
                    label={({
                      cx,
                      cy,
                      midAngle,
                      innerRadius,
                      outerRadius,
                      percent,
                    }: {
                      cx?: number;
                      cy?: number;
                      midAngle?: number;
                      innerRadius?: number;
                      outerRadius?: number;
                      percent?: number;
                    }) => {
                      if (!percent || percent < 0.1) return null;
                      const RADIAN = Math.PI / 180;
                      const r = (innerRadius || 0) + ((outerRadius || 80) - (innerRadius || 0)) * 0.6;
                      const x = (cx || 92) + r * Math.cos(-(midAngle || 0) * RADIAN);
                      const y = (cy || 92) + r * Math.sin(-(midAngle || 0) * RADIAN);
                      return (
                        <text
                          x={x}
                          y={y}
                          fill="#FFFFFF"
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize={11}
                          fontWeight={700}
                        >
                          {`${Math.round(percent * 100)}%`}
                        </text>
                      );
                    }}
                    onMouseEnter={(_, idx) =>
                      setHoveredSegment(nonZeroDonutSlices[idx]?.label || null)
                    }
                    onMouseLeave={() => setHoveredSegment(null)}
                  >
                    {nonZeroDonutSlices.map((seg) => (
                      <Cell
                        key={seg.label}
                        fill={seg.color}
                        opacity={hoveredSegment && hoveredSegment !== seg.label ? 0.45 : 1}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const seg = payload[0].payload as (typeof donutData)[number];
                      return (
                        <div className="rounded-lg border border-outline bg-surface px-2.5 py-1.5 shadow-md text-xs z-20">
                          <div className="font-label text-on-surface">{seg.label}</div>
                          <div className="text-on-surface-variant tabular-nums">
                            <strong className="text-on-surface">{seg.count}</strong> penugasan (
                            {seg.pct.toFixed(1).replace('.', ',')}%)
                          </div>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              )}
            </div>

            <ul className="flex-1 flex flex-col gap-1.5 w-full min-w-0">
              {donutData.map((seg) => (
                <li
                  key={seg.label}
                  onMouseEnter={() => setHoveredSegment(seg.label)}
                  onMouseLeave={() => setHoveredSegment(null)}
                  className={`flex items-center justify-between gap-2 px-1.5 py-1 rounded transition-colors cursor-default ${
                    hoveredSegment === seg.label ? 'bg-hover-tint' : ''
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="font-body text-body-sm text-on-surface truncate">
                      {seg.label}
                    </span>
                  </span>
                  <span className="font-label text-label-sm text-on-surface tabular-nums whitespace-nowrap">
                    {seg.count} ({seg.pct.toFixed(1).replace('.', ',')}%)
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </article>

        {/* Area 2: Bar Chart Tren Penugasan Per Bulan */}
        <article className="lg:col-span-4 bg-surface text-on-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col justify-between">
          <header className="mb-gutter-md flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-on-surface">
              TREN PENUGASAN BULANAN
            </h2>
            <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
              Jan–Des {tahunAnggaran}
            </span>
          </header>

          <div>
            <div className="h-48 flex items-end justify-between gap-1.5 pt-6 pb-2 border-b border-outline">
              {monthlyTrend.map((item) => {
                const heightPct =
                  item.count === 0 ? 6 : Math.max(16, Math.round((item.count / maxTrend) * 94));
                const isHovered = hoveredBar === item.month;
                return (
                  <div
                    key={item.month}
                    className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end cursor-pointer"
                    onMouseEnter={() => setHoveredBar(item.month)}
                    onMouseLeave={() => setHoveredBar(null)}
                  >
                    <span
                      className={`font-label text-[11px] tabular-nums transition-colors ${
                        isHovered ? 'text-primary font-bold' : 'text-on-surface'
                      }`}
                    >
                      {item.count}
                    </span>
                    <div
                      className="w-full max-w-6 rounded-t-sm transition-all duration-200"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: item.count === 0 ? 'var(--color-outline)' : item.color,
                        opacity: item.count === 0 ? 0.35 : hoveredBar && !isHovered ? 0.55 : 1,
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-1.5 pt-2">
              {monthlyTrend.map((item) => (
                <span
                  key={item.month}
                  className={`flex-1 text-center font-label text-[11px] ${
                    hoveredBar === item.month ? 'text-primary' : 'text-on-surface-variant'
                  }`}
                >
                  {item.month}
                </span>
              ))}
            </div>
          </div>
        </article>

        {/* Area 3: Daftar Aktivitas Terbaru / Perlu Tindakan sesuai Penanggung Jawab (Irban / Sekretaris) */}
        <article className="lg:col-span-4 bg-surface text-on-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col justify-between gap-3">
          <header className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BellRing className="w-5 h-5 text-warning shrink-0" aria-hidden={true} />
                <h2 className="font-headline text-headline-md text-on-surface truncate">
                  PERLU TINDAKAN
                </h2>
              </div>
              <span className="font-label text-label-sm text-primary tabular-nums whitespace-nowrap">
                {scopedActionQueue.length} Antrean
              </span>
            </div>

            <div className="flex flex-col gap-1">
              {isPjScopedUser ? (
                <div className="text-[12px] font-body text-on-surface-variant truncate">
                  Penanggung Jawab:{' '}
                  <strong className="text-on-surface">
                    {activePjInfo?.label || activeUser.irban}
                  </strong>
                  {activePjInfo?.pejabat ? ` • ${activePjInfo.pejabat}` : ''}
                </div>
              ) : (
                <>
                  <select
                    value={selectedPjFilter}
                    onChange={(e) => setSelectedPjFilter(e.target.value)}
                    aria-label="Filter Penanggung Jawab Irban atau Sekretaris"
                    className="w-full h-8 px-2.5 rounded border border-outline bg-background text-on-surface font-body text-[12px] focus:border-primary"
                  >
                    <option value="ALL">
                      Semua PJ — Irban / Sekretaris ({actionQueueAll.length})
                    </option>
                    {pjOptions.map((opt) => {
                      const cnt = actionQueueAll.filter((a) => a.irban === opt.value).length;
                      return (
                        <option key={opt.value} value={opt.value}>
                          {opt.label} ({cnt})
                        </option>
                      );
                    })}
                  </select>
                  {activePjInfo?.pejabat && (
                    <div className="text-[11px] font-body text-on-surface-variant truncate">
                      Pejabat PJ: <span className="text-on-surface">{activePjInfo.pejabat}</span>
                    </div>
                  )}
                </>
              )}
            </div>
          </header>

          {actionQueue.length === 0 ? (
            <div className="py-8 text-center font-body text-body-sm text-on-surface-variant my-auto">
              Tidak ada antrean tindakan
              {effectivePjFilter !== 'ALL'
                ? ` untuk ${activePjInfo?.label || effectivePjFilter}`
                : ''}{' '}
              pada TA {tahunAnggaran}.
            </div>
          ) : (
            <div className="flex flex-col gap-2 my-auto">
              <ul className="divide-y divide-outline">
                {actionQueue.map((item) => {
                  const badge = getQueueShortLabel(item.status);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onInspect(item)}
                        className="w-full py-2.5 px-1 -mx-1 rounded flex items-center justify-between gap-3 text-left hover:bg-hover-tint transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="font-title text-title-md text-on-surface truncate">
                            {item.namaPenugasan}
                          </div>
                          <div className="font-body text-body-sm text-on-surface-variant truncate tabular-nums">
                            {getQueueSubtitle(item)}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full font-label text-label-sm whitespace-nowrap shrink-0 ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {scopedActionQueue.length > actionQueue.length && (
                <button
                  type="button"
                  onClick={() => setActiveRoute('daftar')}
                  className="text-left font-label text-[11px] text-primary hover:underline pt-1"
                >
                  Lihat seluruh {scopedActionQueue.length} antrean di Daftar Penugasan
                </button>
              )}
            </div>
          )}
        </article>
      </section>

      {/* Baris 2B: Grafik Recharts Rekapitulasi per Irban / Sekretaris & per Jenis Objek Pengawasan */}
      <section
        aria-label="Rekapitulasi penugasan per Penanggung Jawab dan objek pengawasan"
        className="flex flex-col gap-gutter-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              REKAPITULASI PENUGASAN (TA {tahunAnggaran})
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              Distribusi {yearAssignments.length} penugasan Tahun Anggaran {tahunAnggaran} berdasarkan
              Penanggung Jawab (Irban / Sekretaris) dan kategori objek pengawasan.
            </p>
          </div>
          <span className="font-label text-label-sm text-primary tabular-nums whitespace-nowrap">
            TA {tahunAnggaran} Aktif • {yearAssignments.length} Penugasan
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
          {/* Grafik Recharts: Rekapitulasi Penugasan per Tim Irban / Sekretaris */}
          <article className="lg:col-span-6 bg-surface text-on-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-3">
            <header className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Rekapitulasi Penugasan per Penanggung Jawab
                </h3>
                <p className="font-body text-[12px] text-on-surface-variant tabular-nums">
                  Rincian jumlah dan status penugasan TA {tahunAnggaran} per Irban / Sekretaris
                </p>
              </div>
              <div className="inline-flex items-center rounded border border-outline bg-background p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIrbanChartMode('STACKED')}
                  className={`px-2.5 py-1 rounded font-label text-[11px] transition-colors ${
                    irbanChartMode === 'STACKED'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Per Status
                </button>
                <button
                  type="button"
                  onClick={() => setIrbanChartMode('TOTAL')}
                  className={`px-2.5 py-1 rounded font-label text-[11px] transition-colors ${
                    irbanChartMode === 'TOTAL'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Total
                </button>
              </div>
            </header>

            <div className="grid grid-cols-4 gap-2">
              <div className="rounded border border-outline bg-background px-2.5 py-1.5">
                <div className="font-label text-[10px] uppercase text-on-surface-variant">Total</div>
                <div className="font-title text-sm text-on-surface tabular-nums">
                  {irbanTotals.total}
                </div>
              </div>
              <div className="rounded border border-outline bg-background px-2.5 py-1.5">
                <div className="font-label text-[10px] uppercase text-on-surface-variant">Selesai</div>
                <div className="font-title text-sm text-success tabular-nums">
                  {irbanTotals.selesai}
                </div>
              </div>
              <div className="rounded border border-outline bg-background px-2.5 py-1.5">
                <div className="font-label text-[10px] uppercase text-on-surface-variant">Berjalan</div>
                <div className="font-title text-sm text-primary tabular-nums">
                  {irbanTotals.berjalan}
                </div>
              </div>
              <div className="rounded border border-outline bg-background px-2.5 py-1.5">
                <div className="font-label text-[10px] uppercase text-on-surface-variant">Proses</div>
                <div className="font-title text-sm text-warning tabular-nums">
                  {irbanTotals.proses + irbanTotals.draftRevisi}
                </div>
              </div>
            </div>

            {yearAssignments.length === 0 ? (
              <div className="h-[280px] flex flex-col items-center justify-center text-center rounded-md border border-dashed border-outline bg-background px-4">
                <p className="font-body text-body-sm text-on-surface-variant">
                  Belum ada data penugasan pada Tahun Anggaran {tahunAnggaran}.
                </p>
              </div>
            ) : (
              <div className="w-full h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={irbanChartData}
                    margin={{ top: 10, right: 12, left: -16, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--color-outline)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="irban"
                      tick={{ fontSize: 11, fill: 'var(--color-on-surface-variant)' }}
                      axisLine={{ stroke: 'var(--color-outline)' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: 'var(--color-on-surface-variant)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(76, 126, 243, 0.08)' }}
                      contentStyle={{
                        backgroundColor: 'var(--color-surface)',
                        color: 'var(--color-on-surface)',
                        border: '1px solid var(--color-outline)',
                        borderRadius: '8px',
                        fontSize: '12px',
                        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.16)',
                      }}
                      itemStyle={{ color: 'var(--color-on-surface)' }}
                      labelStyle={{ color: 'var(--color-on-surface)', fontWeight: 600 }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    {irbanChartMode === 'STACKED' ? (
                      <>
                        <Bar dataKey="Selesai" stackId="a" fill="#18A66A" maxBarSize={44} />
                        <Bar dataKey="Berjalan" stackId="a" fill="#2457D6" maxBarSize={44} />
                        <Bar dataKey="Proses" stackId="a" fill="#7652D6" maxBarSize={44} />
                        <Bar
                          dataKey="Draft/Revisi"
                          stackId="a"
                          fill="#F59E0B"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={44}
                        />
                      </>
                    ) : (
                      <Bar
                        dataKey="Total"
                        name="Total Penugasan"
                        fill="var(--color-primary)"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={44}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </article>

          {/* Grafik Recharts: Rekapitulasi Penugasan per Jenis Objek Pengawasan */}
          <article className="lg:col-span-6 bg-surface text-on-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-3">
            <header className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Penugasan per Jenis Objek Pengawasan
                </h3>
                <p className="font-body text-[12px] text-on-surface-variant tabular-nums">
                  Entitas auditi TA {tahunAnggaran} (Pemda, OPD, BUMD, BLUD, Kelurahan, Desa, BUMDes, KDKMP, dll.)
                </p>
              </div>
              <span className="font-label text-[11px] text-on-surface-variant tabular-nums whitespace-nowrap">
                {totalObjekCounted} objek • TA {tahunAnggaran}
              </span>
            </header>

            {totalObjekCounted === 0 ? (
              <div className="h-[280px] flex flex-col items-center justify-center text-center rounded-md border border-dashed border-outline bg-background px-4">
                <p className="font-body text-body-sm text-on-surface-variant">
                  Belum ada objek pengawasan tercatat pada Tahun Anggaran {tahunAnggaran}.
                </p>
              </div>
            ) : (
              <div className="w-full h-[340px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={objectCategoryChartData}
                    layout="vertical"
                    margin={{ top: 6, right: 24, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--color-outline)"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: 'var(--color-on-surface-variant)' }}
                      axisLine={{ stroke: 'var(--color-outline)' }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="kategori"
                      width={130}
                      tick={{ fontSize: 11, fill: 'var(--color-on-surface)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(36, 87, 214, 0.06)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const row = payload[0].payload as (typeof objectCategoryChartData)[number];
                        return (
                          <div className="rounded-lg border border-outline bg-surface px-3 py-2 shadow-md text-xs">
                            <div className="font-label text-on-surface mb-1">{row.kategori}</div>
                            <div className="text-on-surface-variant tabular-nums">
                              Jumlah Objek:{' '}
                              <strong className="text-on-surface">{row.jumlahObjek}</strong>
                            </div>
                            <div className="text-on-surface-variant tabular-nums">
                              Penugasan Terkait:{' '}
                              <strong className="text-on-surface">{row.jumlahPenugasan}</strong>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="jumlahObjek"
                      name="Jumlah Objek"
                      radius={[0, 4, 4, 0]}
                      maxBarSize={24}
                    >
                      {objectCategoryChartData.map((entry) => (
                        <Cell key={entry.kategori} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </article>
        </div>
      </section>

      {/* Baris 3: Tabel Kinerja Penugasan */}
      <section
        aria-label="Tabel ringkasan penugasan"
        className="bg-surface text-on-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              RINGKASAN KINERJA PENUGASAN (TA {tahunAnggaran})
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              Menampilkan {filteredTableRows.length} dari {matchedTableRows.length} penugasan Tahun
              Anggaran {tahunAnggaran} Inspektorat Daerah Kabupaten Sumedang
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search
                className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden={true}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nomor, OPD, ketua tim..."
                aria-label="Cari penugasan"
                className="h-10 pl-9 pr-3.5 rounded border border-outline bg-background text-on-surface placeholder:text-on-surface-variant font-body text-body-sm focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none w-64"
              />
            </div>
            {matchedTableRows.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllTableRows((v) => !v)}
                className="px-3 py-2 rounded border border-outline bg-background text-on-surface hover:bg-hover-tint font-label text-label-sm whitespace-nowrap"
              >
                {showAllTableRows ? 'Ringkas (8)' : `Tampilkan Semua (${matchedTableRows.length})`}
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border border-outline">
          <table className="w-full text-left border-collapse min-w-[920px]">
            <thead className="bg-navy-header text-on-navy-header">
              <tr>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Nomor
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Nama Penugasan
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  OPD
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Penanggung Jawab
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Ketua Tim
                </th>
                <th scope="col" className="px-4 py-3 font-label text-label-sm uppercase">
                  Tanggal Penugasan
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
              {filteredTableRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center font-body text-body-sm text-on-surface-variant"
                  >
                    {searchQuery.trim()
                      ? `Tidak ada penugasan TA ${tahunAnggaran} yang sesuai dengan pencarian “${searchQuery}”.`
                      : `Belum ada data penugasan untuk Tahun Anggaran ${tahunAnggaran}.`}
                  </td>
                </tr>
              ) : (
                filteredTableRows.map((row) => {
                  const ketua =
                    row.team.find((m) => m.role.includes('Ketua'))?.name ||
                    row.team[0]?.name ||
                    '-';
                  const opdLabel =
                    row.opdTargets.length > 1
                      ? `${row.opdTargets[0].opdName} (+${row.opdTargets.length - 1})`
                      : row.opdTargets[0]?.opdName || '-';

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-hover-tint transition-colors duration-100"
                    >
                      <td className="px-4 py-3.5 font-mono text-mono-sm text-primary tabular-nums whitespace-nowrap">
                        {row.nomorRegister}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-md text-on-surface">
                        {row.namaPenugasan}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-on-surface-variant">
                        {opdLabel}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-on-surface whitespace-nowrap">
                        {row.irban === 'Sekretariat' ? 'Sekretaris (Sekretariat)' : row.irban}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-on-surface whitespace-nowrap">
                        {ketua}
                      </td>
                      <td className="px-4 py-3.5 font-body text-body-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                        {formatDateId(row.tanggalPengajuan)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={row.status} compact />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {row.status === 'Diterbitkan' && canAccessRoute('generator') ? (
                          <button
                            type="button"
                            onClick={() => openAssignmentInGenerator(row.id)}
                            aria-label={`Unduh dokumen ${row.nomorRegister}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                          >
                            <FileDown className="w-4 h-4" aria-hidden={true} />
                          </button>
                        ) : (row.status === 'Draft' || row.status === 'Dikembalikan') &&
                          canAccessRoute('usulan') ? (
                          <button
                            type="button"
                            onClick={() => openAssignmentForEdit(row.id)}
                            aria-label={`Perbaiki usulan ${row.nomorRegister}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                          >
                            <Pencil className="w-4 h-4" aria-hidden={true} />
                          </button>
                        ) : row.status === 'Selesai' ? (
                          <button
                            type="button"
                            onClick={() => onInspect(row)}
                            aria-label={`Lihat arsip ${row.nomorRegister}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                          >
                            <FolderOpen className="w-4 h-4" aria-hidden={true} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onInspect(row)}
                            aria-label={`Lihat detail ${row.nomorRegister}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container"
                          >
                            <Eye className="w-4 h-4" aria-hidden={true} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <footer className="text-center py-2 text-on-surface-variant">
        <p className="font-body text-body-sm tabular-nums">
          Tahun Anggaran Aktif {tahunAnggaran} • Sistem Informasi Penugasan APIP • Inspektorat Daerah
          Kabupaten Sumedang
        </p>
      </footer>
    </div>
  );
};
