import {
  AssignmentRecord,
  KmAssignmentDocument,
  KmDocumentKpi,
  KmDocumentRequirement,
  KmDocumentStage,
  KmDocumentStatus,
  KmReviewStatus,
  PermissionKey,
  UserRole,
} from '../../types';

export const KM_STAGE_OPTIONS: KmDocumentStage[] = [
  'PERENCANAAN',
  'PELAKSANAAN',
  'PELAPORAN',
];

export const KM_STAGE_LABELS: Record<KmDocumentStage, string> = {
  PERENCANAAN: 'Perencanaan',
  PELAKSANAAN: 'Pelaksanaan',
  PELAPORAN: 'Pelaporan',
};

export const KM_STATUS_LABELS: Record<KmDocumentStatus, string> = {
  BELUM_ADA: 'Belum Ada',
  DRAFT: 'Draft',
  DIUPLOAD: 'Menunggu Reviu',
  DIREVIEW: 'Sedang Direviu',
  PERLU_PERBAIKAN: 'Perlu Perbaikan',
  REVISI: 'Revisi',
  REVIEW_ULANG: 'Reviu Ulang',
  DISETUJUI: 'Disetujui',
  FINAL: 'Final (Terkunci)',
};

export const KM_REVIEW_STATUS_LABELS: Record<KmReviewStatus, string> = {
  DISETUJUI: 'Disetujui',
  PERLU_PERBAIKAN: 'Perlu Perbaikan',
  TIDAK_SESUAI: 'Tidak Sesuai (Revisi)',
  REVIEW_ULANG: 'Perlu Reviu Ulang',
};

export const KM_REVIEW_TO_DOC_STATUS: Record<KmReviewStatus, KmDocumentStatus> = {
  DISETUJUI: 'DISETUJUI',
  PERLU_PERBAIKAN: 'PERLU_PERBAIKAN',
  TIDAK_SESUAI: 'REVISI',
  REVIEW_ULANG: 'REVIEW_ULANG',
};

export const KM_CATEGORY_DEFAULTS: Record<KmDocumentStage, string> = {
  PERENCANAAN: 'Perencanaan Pengawasan',
  PELAKSANAAN: 'Pelaksanaan Pengawasan',
  PELAPORAN: 'Pelaporan Pengawasan',
};

export const KM_APPLIES_TO_OPTIONS: { value: string; label: string }[] = [
  { value: 'SEMUA', label: 'Semua Jenis Penugasan' },
  { value: 'AUDIT', label: 'Audit (Kinerja / Ketaatan)' },
  { value: 'REVIU', label: 'Reviu' },
  { value: 'EVALUASI', label: 'Evaluasi' },
  { value: 'MONITORING', label: 'Monitoring' },
  { value: 'PEMERIKSAAN_KHUSUS', label: 'Pemeriksaan Khusus / Investigasi' },
  { value: 'PENDAMPINGAN', label: 'Pendampingan / Konsultasi' },
];

export const KM_ALLOWED_EXTENSIONS_DEFAULT = ['pdf', 'doc', 'docx', 'xls', 'xlsx'];

export function getRequirementCategoryName(req: KmDocumentRequirement): string {
  return req.categoryName?.trim() || KM_CATEGORY_DEFAULTS[req.stage];
}

export function isRequirementApplicable(
  req: KmDocumentRequirement,
  jenisPenugasan?: string
): boolean {
  if (!req.isActive) return false;
  const reqType = (req.inspectionType || 'ALL').trim();
  if (!reqType || reqType.toUpperCase() === 'ALL') return true;
  if (!jenisPenugasan) return true;
  return reqType.toLowerCase() === jenisPenugasan.trim().toLowerCase();
}

const RAW_INITIAL_KM_REQUIREMENTS: KmDocumentRequirement[] = [
  // Tahap Perencanaan (8 Wajib)
  {
    id: 'km-req-per-01',
    code: 'KM-PER-01',
    name: 'Pedoman Pengawasan',
    stage: 'PERENCANAAN',
    isMandatory: true,
    sortOrder: 1,
    description: 'Acuan regulasi, petunjuk teknis, dan pedoman pelaksanaan pengawasan sesuai jenis penugasan.',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 15,
    isActive: true,
  },
  {
    id: 'km-req-per-02',
    code: 'KM-PER-02',
    name: 'Surat Pemberitahuan ke Auditi',
    stage: 'PERENCANAAN',
    isMandatory: true,
    sortOrder: 2,
    description: 'Surat resmi pemberitahuan rencana pengawasan kepada pimpinan perangkat daerah/auditi.',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 10,
    isActive: true,
  },
  {
    id: 'km-req-per-03',
    code: 'KM-PER-03',
    name: 'PIA (Pengembangan Informasi Awal)',
    stage: 'PERENCANAAN',
    isMandatory: true,
    sortOrder: 3,
    description: 'Dokumen identifikasi risiko, informasi awal, dan konteks strategis objek pengawasan.',
    allowedExtensions: ['pdf', 'doc', 'docx', 'xls', 'xlsx'],
    maxFileSizeMb: 15,
    isActive: true,
  },
  {
    id: 'km-req-per-04',
    code: 'KM-PER-04',
    name: 'Kartu Penugasan',
    stage: 'PERENCANAAN',
    isMandatory: true,
    sortOrder: 4,
    description: 'Formulir KMA 04 Kartu Penugasan beserta surat pengantar usulan penugasan.',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 10,
    isActive: true,
  },
  {
    id: 'km-req-per-05',
    code: 'KM-PER-05',
    name: 'Surat Perintah Tugas (SPT)',
    stage: 'PERENCANAAN',
    isMandatory: true,
    sortOrder: 5,
    description: 'Surat Perintah Tugas yang telah ditandatangani secara resmi oleh Inspektur Daerah.',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 10,
    isActive: true,
  },
  {
    id: 'km-req-per-06',
    code: 'KM-PER-06',
    name: 'Pernyataan Independensi',
    stage: 'PERENCANAAN',
    isMandatory: true,
    sortOrder: 6,
    description: 'Surat pernyataan independensi dan bebas benturan kepentingan dari seluruh anggota tim.',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 10,
    isActive: true,
  },
  {
    id: 'km-req-per-07',
    code: 'KM-PER-07',
    name: 'Alokasi Anggaran dan Waktu',
    stage: 'PERENCANAAN',
    isMandatory: true,
    sortOrder: 7,
    description: 'Rincian rencana anggaran biaya (RAB) dan alokasi hari penugasan per personel.',
    allowedExtensions: ['pdf', 'xls', 'xlsx', 'doc', 'docx'],
    maxFileSizeMb: 10,
    isActive: true,
  },
  {
    id: 'km-req-per-08',
    code: 'KM-PER-08',
    name: 'PKA (Program Kerja Audit)',
    stage: 'PERENCANAAN',
    isMandatory: true,
    sortOrder: 8,
    description: 'Program Kerja Pengawasan/Audit yang merinci tujuan, prosedur, waktu, dan penanggung jawab.',
    allowedExtensions: ['pdf', 'doc', 'docx', 'xls', 'xlsx'],
    maxFileSizeMb: 15,
    isActive: true,
  },

  // Tahap Pelaksanaan (12 Dokumen)
  {
    id: 'km-req-pel-01',
    code: 'KM-PEL-01',
    name: 'Entry Meeting',
    stage: 'PELAKSANAAN',
    isMandatory: true,
    sortOrder: 9,
    description: 'Daftar hadir, notula, dan dokumentasi pertemuan pembukaan bersama pimpinan auditi.',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 15,
    isActive: true,
  },
  {
    id: 'km-req-pel-02',
    code: 'KM-PEL-02',
    name: 'Kertas Kerja',
    stage: 'PELAKSANAAN',
    isMandatory: true,
    sortOrder: 10,
    description: 'Kertas Kerja Pengawasan (KKP) lengkap beserta indeks silang dan bukti pendukung.',
    allowedExtensions: ['pdf', 'xls', 'xlsx', 'doc', 'docx'],
    maxFileSizeMb: 25,
    isActive: true,
  },
  {
    id: 'km-req-pel-03',
    code: 'KM-PEL-03',
    name: 'Lembar Reviu',
    stage: 'PELAKSANAAN',
    isMandatory: true,
    sortOrder: 11,
    description: 'Review Sheet berjenjang (Dalnis Hijau, Pengendali Mutu Putih, Inspektur Kuning).',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 10,
    isActive: true,
  },
  {
    id: 'km-req-pel-04',
    code: 'KM-PEL-04',
    name: 'Supervisi',
    stage: 'PELAKSANAAN',
    isMandatory: true,
    sortOrder: 12,
    description: 'Catatan dan berita acara pelaksanaan supervisi berjenjang oleh Dalnis/Pengendali Mutu.',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 10,
    isActive: true,
  },
  {
    id: 'km-req-pel-05',
    code: 'KM-PEL-05',
    name: 'Checklist Penyelesaian Pengujian dan Evaluasi',
    stage: 'PELAKSANAAN',
    isMandatory: true,
    sortOrder: 13,
    description: 'Daftar periksa kelengkapan seluruh prosedur pengujian sesuai PKA sebelum penyusunan NHP.',
    allowedExtensions: ['pdf', 'doc', 'docx', 'xls', 'xlsx'],
    maxFileSizeMb: 10,
    isActive: true,
  },
  {
    id: 'km-req-pel-06',
    code: 'KM-PEL-06',
    name: 'Map Biru / Routing Slip',
    stage: 'PELAKSANAAN',
    isMandatory: true,
    sortOrder: 14,
    description: 'Lembar kendali alur perpindahan dan persetujuan konsep laporan (routing slip).',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 10,
    isActive: true,
  },
  {
    id: 'km-req-pel-07',
    code: 'KM-PEL-07',
    name: 'Konsep Temuan dan Rencana Tindak Lanjut',
    stage: 'PELAKSANAAN',
    isMandatory: true,
    sortOrder: 15,
    description: 'Konsep sementara kondisi, kriteria, sebab, akibat, dan rekomendasi beserta tanggapan awal.',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 15,
    isActive: true,
  },
  {
    id: 'km-req-pel-08',
    code: 'KM-PEL-08',
    name: 'Laporan Tindak Lanjut',
    stage: 'PELAKSANAAN',
    isMandatory: false,
    sortOrder: 16,
    description: 'Dokumen pemantauan atau laporan tindak lanjut atas temuan periode sebelumnya (jika ada).',
    allowedExtensions: ['pdf', 'doc', 'docx', 'xls', 'xlsx'],
    maxFileSizeMb: 15,
    isActive: true,
  },
  {
    id: 'km-req-pel-09',
    code: 'KM-PEL-09',
    name: 'Dokumen Temuan',
    stage: 'PELAKSANAAN',
    isMandatory: false,
    sortOrder: 17,
    description: 'Berkas bukti fisik/pendukung khusus temuan signifikan atau bernilai finansial (jika ada).',
    allowedExtensions: ['pdf', 'xls', 'xlsx', 'doc', 'docx'],
    maxFileSizeMb: 25,
    isActive: true,
  },
  {
    id: 'km-req-pel-10',
    code: 'KM-PEL-10',
    name: 'Exit Meeting',
    stage: 'PELAKSANAAN',
    isMandatory: true,
    sortOrder: 18,
    description: 'Daftar hadir, notula, dan dokumentasi pembahasan akhir hasil pengawasan dengan auditi.',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 15,
    isActive: true,
  },
  {
    id: 'km-req-pel-11',
    code: 'KM-PEL-11',
    name: 'NHP',
    stage: 'PELAKSANAAN',
    isMandatory: true,
    sortOrder: 19,
    description: 'Naskah Hasil Pengawasan/Pemeriksaan yang disampaikan kepada pimpinan objek pengawasan.',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 15,
    isActive: true,
  },
  {
    id: 'km-req-pel-12',
    code: 'KM-PEL-12',
    name: 'Berita Acara NHP',
    stage: 'PELAKSANAAN',
    isMandatory: true,
    sortOrder: 20,
    description: 'Berita acara kesepakatan/pembahasan NHP yang ditandatangani kedua belah pihak.',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 10,
    isActive: true,
  },

  // Tahap Pelaporan (3 Wajib)
  {
    id: 'km-req-lap-01',
    code: 'KM-LAP-01',
    name: 'Laporan Hasil Pengawasan (LHP)',
    stage: 'PELAPORAN',
    isMandatory: true,
    sortOrder: 21,
    description: 'Laporan Hasil Pengawasan definitif yang telah ditandatangani Inspektur Daerah.',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 25,
    isActive: true,
  },
  {
    id: 'km-req-lap-02',
    code: 'KM-LAP-02',
    name: 'Rencana Aksi Penyelesaian Rekomendasi Temuan',
    stage: 'PELAPORAN',
    isMandatory: true,
    sortOrder: 22,
    description: 'Rencana aksi dan komitmen batas waktu tindak lanjut rekomendasi oleh auditi.',
    allowedExtensions: ['pdf', 'doc', 'docx', 'xls', 'xlsx'],
    maxFileSizeMb: 15,
    isActive: true,
  },
  {
    id: 'km-req-lap-03',
    code: 'KM-LAP-03',
    name: 'Resume LHP',
    stage: 'PELAPORAN',
    isMandatory: true,
    sortOrder: 23,
    description: 'Ikhtisar eksekutif hasil pengawasan untuk pelaporan kepada Bupati/Sekretaris Daerah.',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    maxFileSizeMb: 10,
    isActive: true,
  },
];

export const INITIAL_KM_REQUIREMENTS: KmDocumentRequirement[] = RAW_INITIAL_KM_REQUIREMENTS.map(
  (req) => ({
    ...req,
    categoryName: req.categoryName || KM_CATEGORY_DEFAULTS[req.stage],
    inspectionType: req.inspectionType || 'ALL',
    appliesTo: req.appliesTo || 'SEMUA',
    requiresReview: req.requiresReview ?? true,
    requiresApproval: req.requiresApproval ?? true,
  })
);

export function buildEmptyKmDocument(
  assignmentId: string,
  req: KmDocumentRequirement
): KmAssignmentDocument {
  return {
    id: `km-doc-${assignmentId}-${req.id}`,
    assignmentId,
    requirementId: req.id,
    requirementCode: req.code,
    requirementName: req.name,
    stage: req.stage,
    isMandatory: req.isMandatory,
    status: 'BELUM_ADA',
    currentVersion: 0,
    isLocked: false,
    versions: [],
    reviews: [],
    updatedAt: '',
  };
}

export function buildChecklistForAssignment(
  assignmentId: string,
  requirements: KmDocumentRequirement[],
  storedDocs: KmAssignmentDocument[],
  jenisPenugasan?: string
): KmAssignmentDocument[] {
  const activeReqs = requirements
    .filter((r) => isRequirementApplicable(r, jenisPenugasan))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const byReqId = new Map<string, KmAssignmentDocument>();
  storedDocs.forEach((doc) => {
    if (doc.assignmentId === assignmentId) {
      byReqId.set(doc.requirementId, doc);
    }
  });

  return activeReqs.map((req) => {
    const existing = byReqId.get(req.id);
    if (!existing) return buildEmptyKmDocument(assignmentId, req);
    return {
      ...existing,
      requirementCode: req.code,
      requirementName: req.name,
      stage: req.stage,
      isMandatory: req.isMandatory,
    };
  });
}

export function calculateKmKpi(
  requirements: KmDocumentRequirement[],
  checklistDocs: KmAssignmentDocument[],
  jenisPenugasan?: string
): KmDocumentKpi {
  const activeReqs = requirements.filter((r) => isRequirementApplicable(r, jenisPenugasan));
  const byReqId = new Map<string, KmAssignmentDocument>();
  checklistDocs.forEach((d) => byReqId.set(d.requirementId, d));

  const totalRequired = activeReqs.length;
  let mandatoryRequired = 0;
  let mandatoryAvailable = 0;
  let mandatoryFinal = 0;
  let availableCount = 0;
  let finalCount = 0;
  let needsRevisionCount = 0;
  let notYetAvailableCount = 0;
  let reviewQueueCount = 0;

  activeReqs.forEach((req) => {
    const doc = byReqId.get(req.id);
    const status: KmDocumentStatus = doc?.status || 'BELUM_ADA';
    if (req.isMandatory) mandatoryRequired += 1;

    if (status !== 'BELUM_ADA') {
      availableCount += 1;
      if (req.isMandatory) mandatoryAvailable += 1;
    } else if (req.isMandatory) {
      notYetAvailableCount += 1;
    }

    if (status === 'FINAL') {
      finalCount += 1;
      if (req.isMandatory) mandatoryFinal += 1;
    }

    if (status === 'PERLU_PERBAIKAN' || status === 'REVISI') {
      needsRevisionCount += 1;
    }

    if (status === 'DIUPLOAD' || status === 'DIREVIEW' || status === 'REVIEW_ULANG') {
      reviewQueueCount += 1;
    }
  });

  const completenessRate =
    mandatoryRequired > 0 ? Math.round((mandatoryFinal / mandatoryRequired) * 100) : 0;
  const availabilityRate =
    mandatoryRequired > 0 ? Math.round((mandatoryAvailable / mandatoryRequired) * 100) : 0;

  let statusCategory: KmDocumentKpi['statusCategory'] = 'KRITIS';
  if (completenessRate === 100 && mandatoryRequired > 0) statusCategory = 'LENGKAP';
  else if (completenessRate >= 90) statusCategory = 'HAMPIR_LENGKAP';
  else if (completenessRate >= 70) statusCategory = 'BELUM_LENGKAP';

  return {
    totalRequired,
    mandatoryRequired,
    mandatoryAvailable,
    mandatoryFinal,
    availableCount,
    finalCount,
    needsRevisionCount,
    notYetAvailableCount,
    reviewQueueCount,
    completenessRate,
    availabilityRate,
    statusCategory,
  };
}

export function buildInitialKmDocuments(
  assignments: AssignmentRecord[],
  requirements: KmDocumentRequirement[]
): KmAssignmentDocument[] {
  if (!assignments.length || !requirements.length) return [];
  const first = assignments[0];
  const reqMap = new Map(requirements.map((r) => [r.code, r]));
  const seeded: KmAssignmentDocument[] = [];
  const baseDate = first.tanggalMulai || '2026-03-02';
  const nowIso = `${baseDate}T09:00:00.000Z`;

  const makeDoc = (
    assignment: AssignmentRecord,
    code: string,
    status: KmDocumentStatus,
    fileName: string,
    docNumber: string,
    changeNotes: string,
    reviewerNotes?: string
  ) => {
    const req = reqMap.get(code);
    if (!req) return;
    const isFinal = status === 'FINAL';
    const isApproved = status === 'DISETUJUI' || isFinal;
    const hasReview = isApproved || status === 'PERLU_PERBAIKAN' || status === 'REVISI';
    const primaryObjek =
      assignment.opdTargets?.[0]?.opdName ||
      assignment.namaPenugasan ||
      assignment.nomorRegister;
    const ketuaTim =
      assignment.team?.find((m) => m.role === 'Ketua Tim (KT)')?.name || 'Ketua Tim';
    const pengendaliTeknis =
      assignment.team?.find((m) => m.role === 'Pengendali Teknis (PT)')?.name ||
      'Pengendali Teknis';
    const penanggungJawab =
      assignment.team?.find((m) => m.role === 'Penanggung Jawab (PJ)')?.name ||
      assignment.irban ||
      'Irban Wilayah';

    seeded.push({
      id: `km-doc-${assignment.id}-${req.id}`,
      assignmentId: assignment.id,
      requirementId: req.id,
      requirementCode: req.code,
      requirementName: req.name,
      stage: req.stage,
      isMandatory: req.isMandatory,
      status,
      documentNumber: docNumber,
      documentDate: baseDate,
      title: `${req.name} - ${primaryObjek}`,
      description: req.description,
      currentVersion: 1,
      currentFileName: fileName,
      currentFileSizeBytes: 245_760,
      currentMimeType: 'application/pdf',
      lastUploadedBy: ketuaTim,
      lastUploadedAt: nowIso,
      lastReviewedBy: hasReview ? pengendaliTeknis : undefined,
      lastReviewedAt: hasReview ? nowIso : undefined,
      lastReviewNotes: reviewerNotes,
      approvedBy: isApproved ? penanggungJawab : undefined,
      approvedAt: isApproved ? nowIso : undefined,
      finalizedBy: isFinal ? 'Inspektur Daerah' : undefined,
      finalizedAt: isFinal ? nowIso : undefined,
      isLocked: isFinal,
      versions: [
        {
          id: `km-ver-${assignment.id}-${req.id}-1`,
          versionNumber: 1,
          versionLabel: 'V1',
          fileName,
          fileSizeBytes: 245_760,
          mimeType: 'application/pdf',
          changeNotes,
          uploadedBy: ketuaTim,
          uploadedByRole: 'Ketua Tim',
          uploadedAt: nowIso,
        },
      ],
      reviews: hasReview
        ? [
            {
              id: `km-rev-${assignment.id}-${req.id}-1`,
              versionNumber: 1,
              reviewerName: pengendaliTeknis,
              reviewerRole: 'Pengendali Teknis',
              status:
                status === 'PERLU_PERBAIKAN'
                  ? 'PERLU_PERBAIKAN'
                  : status === 'REVISI'
                  ? 'TIDAK_SESUAI'
                  : 'DISETUJUI',
              notes:
                reviewerNotes ||
                'Dokumen telah memenuhi struktur dan kelengkapan administrasi pengawasan.',
              reviewedAt: nowIso,
            },
          ]
        : [],
      updatedAt: nowIso,
    });
  };

  makeDoc(
    first,
    'KM-PER-01',
    'FINAL',
    'Pedoman_Pengawasan_TA2026.pdf',
    '700.1/01/PDM/2026',
    'Unggah pedoman pengawasan sesuai mandat PKPT.'
  );
  makeDoc(
    first,
    'KM-PER-04',
    'DISETUJUI',
    'Kartu_Penugasan_KMA04.pdf',
    first.nomorRegister,
    'Kartu penugasan telah disetujui secara berjenjang.',
    'Sesuai format KMA 04 Inspektorat Daerah Kabupaten Sumedang.'
  );
  makeDoc(
    first,
    'KM-PER-05',
    'FINAL',
    'Surat_Perintah_Tugas.pdf',
    first.nomorSp || '800.1.11.1/SP-01/ITDA/2026',
    'SPT resmi bertanda tangan Inspektur Daerah.'
  );
  makeDoc(
    first,
    'KM-PER-08',
    'DIUPLOAD',
    'PKA_Program_Kerja_Audit_V1.pdf',
    '700.1/PKA/01/2026',
    'Pengajuan draf PKA untuk direviu Pengendali Teknis.'
  );
  makeDoc(
    first,
    'KM-PEL-02',
    'PERLU_PERBAIKAN',
    'KKP_Awal_Tim.pdf',
    'KKP-01/2026',
    'Unggah kertas kerja hasil pengujian awal.',
    'Lengkapi indeks silang bukti pada lembar pengujian belanja barang dan jasa.'
  );

  if (assignments.length > 1) {
    const second = assignments[1];
    makeDoc(
      second,
      'KM-PER-03',
      'REVIEW_ULANG',
      'PIA_Perencanaan_Awal_V1.pdf',
      '700.1/PIA/02/2026',
      'Perbaikan analisis risiko pada dokumen PIA.'
    );
  }

  return seeded;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatKmDateTime(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getKmRoleCapabilities(
  role: UserRole,
  hasPermission: (p: PermissionKey) => boolean
) {
  const canUpload = true;
  const canReview =
    role === 'Admin' ||
    role === 'Inspektur' ||
    role === 'Irban' ||
    role === 'Pengendali Teknis' ||
    role === 'Ketua Tim' ||
    hasPermission('verify_usulan');
  const canApprove =
    role === 'Admin' ||
    role === 'Inspektur' ||
    role === 'Irban' ||
    role === 'Pengendali Teknis' ||
    hasPermission('approve_irban') ||
    hasPermission('approve_inspektur');
  const canFinalize =
    role === 'Admin' ||
    role === 'Inspektur' ||
    role === 'Irban' ||
    hasPermission('approve_irban') ||
    hasPermission('approve_inspektur');
  const canManageMaster = hasPermission('manage_master_dokumen');

  return { canUpload, canReview, canApprove, canFinalize, canManageMaster };
}
