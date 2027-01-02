export type AssignmentStatus =
  | 'Draft'
  | 'Diajukan'
  | 'Verifikasi'
  | 'Menunggu Persetujuan Irban'
  | 'Menunggu Persetujuan'
  | 'Disetujui'
  | 'Dikembalikan'
  | 'Diterbitkan'
  | 'Selesai';

export type IrbanCode =
  | 'Sekretariat'
  | 'Irban I'
  | 'Irban II'
  | 'Irban III'
  | 'Irban ARB'
  | 'Irban Khusus';

export const IRBAN_OPTIONS: IrbanCode[] = [
  'Sekretariat',
  'Irban I',
  'Irban II',
  'Irban III',
  'Irban ARB',
  'Irban Khusus',
];

export type AuditiCategory =
  | 'Pemda'
  | 'OPD'
  | 'BUMD'
  | 'BLUD'
  | 'Kelurahan'
  | 'Desa'
  | 'BUM Desa'
  | 'BUM Desa Bersama'
  | 'KDKMP'
  | 'PAUD'
  | 'Sekolah Formal'
  | 'Perorangan / Kelompok';

export const AUDITI_CATEGORIES: AuditiCategory[] = [
  'Pemda',
  'OPD',
  'BUMD',
  'BLUD',
  'Kelurahan',
  'Desa',
  'BUM Desa',
  'BUM Desa Bersama',
  'KDKMP',
  'PAUD',
  'Sekolah Formal',
  'Perorangan / Kelompok',
];

export type JenjangSekolah = 'SD' | 'SMP' | 'MI' | 'MTs' | 'SMA' | 'SMK';

export const JENJANG_SEKOLAH_OPTIONS: JenjangSekolah[] = [
  'SD',
  'SMP',
  'MI',
  'MTs',
  'SMA',
  'SMK',
];

export const JENJANG_PAUD_OPTIONS: string[] = ['PAUD', 'PAUDQ', 'TK', 'KB', 'TPA', 'SPS', 'RA'];

export type StatusSekolah = 'Negeri' | 'Swasta';

export const STATUS_SEKOLAH_OPTIONS: StatusSekolah[] = ['Negeri', 'Swasta'];

export type JenisPenugasan = string;

export type UserRole =
  | 'Admin'
  | 'Inspektur'
  | 'Irban'
  | 'Pengendali Teknis'
  | 'Ketua Tim'
  | 'Anggota';

export const USER_ROLE_OPTIONS: {
  role: UserRole;
  label: string;
  description: string;
  badgeClass: string;
}[] = [
  {
    role: 'Admin',
    label: 'Admin',
    description: 'Administrator sistem dengan kewenangan penuh mengelola matriks hak akses, role, pengguna, dan pengaturan aplikasi.',
    badgeClass: 'bg-danger-container text-on-danger-container',
  },
  {
    role: 'Inspektur',
    label: 'Inspektur',
    description: 'Persetujuan akhir, kebijakan pengawasan, dan pemantauan seluruh Penanggung Jawab.',
    badgeClass: 'bg-primary-container text-on-primary-container',
  },
  {
    role: 'Irban',
    label: 'Irban',
    description: 'Penanggung jawab wilayah, verifikasi & persetujuan tingkat Irban serta pemantauan.',
    badgeClass: 'bg-accent-cyan-container text-on-accent-cyan-container',
  },
  {
    role: 'Pengendali Teknis',
    label: 'Pengendali Teknis (Supervisor)',
    description: 'Verifikasi administrasi, supervisi mutu teknis, dan penerbitan Nomor SP.',
    badgeClass: 'bg-accent-purple-container text-on-accent-purple-container',
  },
  {
    role: 'Ketua Tim',
    label: 'Ketua Tim',
    description: 'Penyusunan usulan penugasan, pelaksanaan pengawasan, dan generate dokumen tim.',
    badgeClass: 'bg-success-container text-on-success-container',
  },
  {
    role: 'Anggota',
    label: 'Anggota',
    description: 'Pemantauan progres penugasan lapangan dan akses dokumen penugasan.',
    badgeClass: 'bg-warning-container text-on-warning-container',
  },
];

export type PermissionKey =
  | 'view_dashboard'
  | 'manage_pkpt'
  | 'manage_ranwas'
  | 'manage_km'
  | 'create_usulan'
  | 'view_daftar'
  | 'verify_usulan'
  | 'approve_irban'
  | 'approve_inspektur'
  | 'issue_sp'
  | 'manage_monitoring'
  | 'generate_docs'
  | 'view_arsip'
  | 'view_master_dokumen'
  | 'manage_master_dokumen'
  | 'manage_master'
  | 'manage_settings'
  | 'view_audit_log';

export const PERMISSION_DEFINITIONS: {
  key: PermissionKey;
  label: string;
  group:
    | 'Ringkasan & Perencanaan'
    | 'Penugasan'
    | 'Persetujuan'
    | 'Dokumen & Monitoring'
    | 'Administrasi';
}[] = [
  { key: 'view_dashboard', label: 'Akses Dashboard', group: 'Ringkasan & Perencanaan' },
  { key: 'manage_pkpt', label: 'Program Kerja (PKPT)', group: 'Ringkasan & Perencanaan' },
  { key: 'manage_ranwas', label: 'Perencanaan (Ranwas)', group: 'Ringkasan & Perencanaan' },
  { key: 'manage_km', label: 'Kendali Mutu (KM)', group: 'Ringkasan & Perencanaan' },
  { key: 'create_usulan', label: 'Buat & Edit Usulan', group: 'Penugasan' },
  { key: 'view_daftar', label: 'Daftar Penugasan', group: 'Penugasan' },
  { key: 'verify_usulan', label: 'Verifikasi Administrasi', group: 'Persetujuan' },
  { key: 'approve_irban', label: 'Persetujuan Irban', group: 'Persetujuan' },
  { key: 'approve_inspektur', label: 'Persetujuan Inspektur', group: 'Persetujuan' },
  { key: 'issue_sp', label: 'Terbitkan Nomor SP', group: 'Persetujuan' },
  { key: 'manage_monitoring', label: 'Update Progres Monitoring', group: 'Dokumen & Monitoring' },
  { key: 'generate_docs', label: 'Generate & Unduh Dokumen', group: 'Dokumen & Monitoring' },
  { key: 'view_arsip', label: 'Arsip Digital', group: 'Dokumen & Monitoring' },
  { key: 'view_master_dokumen', label: 'Akses Master Dokumen', group: 'Dokumen & Monitoring' },
  { key: 'manage_master', label: 'Kelola Master Data (Khusus Admin)', group: 'Administrasi' },
  { key: 'manage_master_dokumen', label: 'Kelola Master Dokumen', group: 'Administrasi' },
  { key: 'manage_settings', label: 'Kelola Pengaturan & Role (Khusus Admin)', group: 'Administrasi' },
  { key: 'view_audit_log', label: 'Lihat & Ekspor Audit Log', group: 'Administrasi' },
];

export type RolePermissionMap = Record<UserRole, PermissionKey[]>;

export type SystemAuditCategory =
  | 'Usulan'
  | 'Verifikasi'
  | 'Persetujuan'
  | 'Nomor SP'
  | 'Monitoring'
  | 'Dokumen'
  | 'Master Data'
  | 'Pengaturan'
  | 'Role & Akses';

export interface SystemAuditLog {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  actorIrban?: IrbanCode;
  category: SystemAuditCategory;
  action: string;
  targetRef?: string;
  detail: string;
  irban?: IrbanCode;
}

export type NavRoute =
  | 'dashboard'
  | 'pkpt'
  | 'ranwas'
  | 'kendali-mutu'
  | 'usulan'
  | 'daftar'
  | 'verifikasi'
  | 'persetujuan-irban'
  | 'persetujuan-inspektur'
  | 'nomor-sp'
  | 'generator'
  | 'monitoring'
  | 'arsip'
  | 'master'
  | 'master-dokumen'
  | 'pengaturan';

export interface UserProfile {
  id: string;
  name: string;
  initials: string;
  role: UserRole;
  roleLabel: string;
  nip: string;
  password?: string;
  irban?: IrbanCode;
  avatarColor: string;
}

export interface TeamMember {
  id: string;
  role:
    | 'Penanggung Jawab (PJ)'
    | 'Pengendali Mutu (PM)'
    | 'Pengendali Teknis (PT)'
    | 'Ketua Tim (KT)'
    | 'Anggota Tim (AT)';
  name: string;
  nip: string;
  pangkat: string;
  jabatan: string;
  days: number;
}

export interface DasarSpItem {
  id: string;
  tahunAnggaran: number;
  nomorUrut: number;
  uraian: string;
  aktif: boolean;
}

export interface OpdTarget {
  id: string;
  kategoriEntitas?: AuditiCategory;
  opdName: string;
  auditiName: string;
  tujuanSppd: string;
  alamat: string;
}

export interface ApprovalLog {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  note: string;
  statusTo: AssignmentStatus;
}

export interface GeneratedDocument {
  id: string;
  assignmentId: string;
  nomorRegister: string;
  docTypeIndex: number; // 1..8
  docTypeName: string;
  fileName: string;
  templateVersion: string;
  generatedAt: string;
  version: string;
  folderPath: string;
  sizeLabel: string;
}

export interface VerificationChecklist {
  uraianDanDasar: boolean;
  dataOpdDanAuditi: boolean;
  susunanTimAktif: boolean;
  jadwalEfektif: boolean;
}

export interface AssignmentRecord {
  id: string;
  nomorRegister: string;
  tahunAnggaran: number;
  jenisPenugasan: JenisPenugasan;
  irban: IrbanCode;
  namaPenugasan: string;
  uraianPenugasan: string;
  dasarSp: string;
  opdTargets: OpdTarget[];
  modeReviewSheet: 'Satu Halaman per OPD' | 'Gabungan Seluruh OPD';
  team: TeamMember[];
  tanggalMulai: string; // YYYY-MM-DD
  tanggalSelesai: string; // YYYY-MM-DD
  tanggalPengajuan: string; // YYYY-MM-DD
  hariKerja: number;
  kodeAkunAnggaran: string;
  alatAngkutan: string;
  biayaEstimasi: number;
  status: AssignmentStatus;
  version: string;
  nomorSp?: string;
  tanggalSp?: string;
  pengusulName: string;
  verificationChecklist: VerificationChecklist;
  catatanTerakhir?: string;
  progressPercent: number;
  logs: ApprovalLog[];
}

export interface MasterOpd {
  id: string;
  kode: string;
  kategori: AuditiCategory;
  nama: string;
  pimpinan: string;
  alamat: string;
  wilayahIrban: IrbanCode;
  // Data khusus Sekolah Formal
  npsn?: string;
  jenjang?: string;
  statusSekolah?: StatusSekolah;
  desa?: string;
  kecamatan?: string;
  // Data khusus Perorangan / Kelompok
  nik?: string;
  noKontak?: string;
}

export interface MasterPegawai {
  id: string;
  nip: string;
  nama: string;
  pangkat: string;
  jabatan: string;
  irban: IrbanCode;
  aktif: boolean;
}

export interface MasterJenisPengawasan {
  id: string;
  kode: string;
  nama: string;
  deskripsi: string;
  aktif: boolean;
}

export interface MasterPenanggungJawab {
  id: string;
  kode: string;
  nama: string;
  pejabatNama: string;
  nip: string;
  jabatan: string;
  deskripsi: string;
  aktif: boolean;
}

export type JabatanKelompok =
  | 'Struktural'
  | 'Jabatan Fungsional'
  | 'Fungsional Auditor'
  | 'Fungsional PPUPD'
  | 'Pelaksana';

export const JABATAN_KELOMPOK_OPTIONS: JabatanKelompok[] = [
  'Struktural',
  'Jabatan Fungsional',
  'Fungsional Auditor',
  'Fungsional PPUPD',
  'Pelaksana',
];

export interface MasterJabatan {
  id: string;
  kode: string;
  nama: string;
  kelompok: JabatanKelompok;
  deskripsi: string;
  aktif: boolean;
}

export interface MasterPangkat {
  id: string;
  kode: string;
  pangkat: string;
  golongan: string;
  keterangan: string;
  aktif: boolean;
}

export interface AppSettings {
  instansi: string;
  alamatInstansi: string;
  telepon: string;
  email: string;
  kodeKlasifikasiSp: string;
  prefixNomorSp: string;
  nomorSpTerakhir: number;
  inspekturNama: string;
  inspekturNip: string;
  inspekturPangkat: string;
  defaultTahunAnggaran: number;
  tahunAnggaranMulai: number;
  tahunAnggaranSelesai: number;
  autoArchiveDrivePath: string;
  // Informasi Lembaga: Koneksi GDrive & Aset Visual
  gdriveFolderName: string;
  gdriveFolderId?: string;
  gdriveAutoUpload: boolean;
  kopDinasDataUrl?: string;
  kopDinasFileName?: string;
  kopDinasUseInDocx: boolean;
  logoAplikasiDataUrl?: string;
  logoAplikasiFileName?: string;
  dasarSpList?: DasarSpItem[];
}

export type PkptStatus = 'DRAFT' | 'DITETAPKAN' | 'BERJALAN' | 'SELESAI';

export interface PkptProgram {
  id: string;
  kodeProgram: string;
  tahun: number;
  judulProgram: string;
  namaKegiatan: string;
  namaSubKegiatan: string;
  namaAktivitas: string;
  pelaksanaIrban: string;
  opdDiawasi: string;
  paguAnggaran: number;
  rencanaObjek: number;
  sptTerbit: number;
  dasarHukum: string;
  tujuanStrategis: string;
  status: PkptStatus;
}

export type RanwasStatus =
  | 'DRAFT'
  | 'PIA_DIAJUKAN'
  | 'PIA_DISETUJUI'
  | 'DPP_PKP_DIAJUKAN'
  | 'REVISI'
  | 'DISETUJUI'
  | 'TERBIT_SPT';

export interface RanwasPiaAttachment {
  id: string;
  namaFile: string;
  keterangan: string;
  ukuran?: string;
  tanggal: string;
}

export interface TemplateSectionDraft {
  key: string;
  label: string;
  content: string;
}

export interface RanwasPiaData {
  sasaranStrategis: string;
  profilRisiko: 'Tinggi' | 'Sedang' | 'Rendah';
  skorRisiko: number;
  areaFokus: string;
  ruangLingkup: string;
  kriteriaEvaluasi: string;
  metodologi: string;
  kebutuhanSumberDaya: string;
  estimasiHari: number;
  estimasiAnggaran: number;
  dikecualikan: boolean;
  alasanPengecualian: string;
  lampiran: RanwasPiaAttachment[];
  statusPia: 'Belum Diajukan' | 'Diajukan' | 'Disetujui' | 'Revisi' | 'Dikecualikan';
  catatanReviuPia?: string;
  aiDraftSections?: TemplateSectionDraft[];
}

export interface RanwasDppData {
  nomorDpp: string;
  dasarPenugasan: string;
  tujuanPengawasan: string;
  objekPengawasan: string;
  lokasi: string;
  periodeMulai: string;
  periodeSelesai: string;
  susunanTim: TeamMember[];
  biayaOperasional: number;
  versiRevisi: number;
  catatanRevisi: string;
  alatAngkutan?: string;
  aiDraftSections?: TemplateSectionDraft[];
}

export interface RanwasWorkStep {
  id: string;
  urutan: number;
  tujuanAudit: string;
  langkahKerja: string;
  teknikPengujian: string;
  kriteriaPembanding: string;
  pelaksana: string;
  estimasiJam: number;
  selesai: boolean;
  referensiKertasKerja?: string;
}

export interface RanwasReviewNote {
  id: string;
  timestamp: string;
  reviewer: string;
  role: string;
  tahap: 'PIA' | 'DPP' | 'PKP' | 'Supervisi' | 'Konversi SPT';
  keputusan: 'Catatan' | 'Setujui' | 'Revisi' | 'Terbitkan SPT';
  komentar: string;
}

export interface RanwasAuditLog {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  aksi: string;
  detail: string;
}

export interface RanwasPlan {
  id: string;
  kodeRanwas: string;
  tahun: number;
  pkptProgramId?: string;
  pkptKode?: string;
  judul: string;
  jenisPenugasan: string;
  irban: IrbanCode;
  kategoriEntitas?: AuditiCategory;
  opdNama: string;
  opdTargets?: OpdTarget[];
  pimpinanAuditi: string;
  alamatAuditi: string;
  penanggungJawab: string;
  pengendaliTeknis: string;
  ketuaTim: string;
  status: RanwasStatus;
  updatedAt: string;
  pia: RanwasPiaData;
  dpp: RanwasDppData;
  programKerja: RanwasWorkStep[];
  reviewNotes: RanwasReviewNote[];
  auditTrail: RanwasAuditLog[];
  convertedAssignmentId?: string;
  convertedNomorRegister?: string;
}

export interface BackupPayload {
  version: string;
  appName: string;
  exportedAt: string;
  data: {
    assignments: AssignmentRecord[];
    documents: GeneratedDocument[];
    pkptItems?: PkptProgram[];
    ranwasItems?: RanwasPlan[];
    kmRequirements?: KmDocumentRequirement[];
    kmDocuments?: KmAssignmentDocument[];
    masterOpd: MasterOpd[];
    masterPegawai: MasterPegawai[];
    masterJenisPengawasan: MasterJenisPengawasan[];
    masterPenanggungJawab?: MasterPenanggungJawab[];
    masterJabatan?: MasterJabatan[];
    masterPangkat?: MasterPangkat[];
    settings: AppSettings;
    notifications: NotificationItem[];
    activeUserId: string;
    tahunAnggaran: number;
    userProfiles?: UserProfile[];
    rolePermissions?: RolePermissionMap;
    auditLogs?: SystemAuditLog[];
    docTemplates?: DocumentTemplateConfig[];
  };
}

export interface DocumentTemplateConfig {
  index: number;
  name: string;
  shortName: string;
  subtitle: string;
  templateVersion: string;
  group: 'primary' | 'purple' | 'cyan';
  enabled: boolean;
  headerTitle: string;
  openingText: string;
  closingNote: string;
  customFileName?: string;
  customFileDataUrl?: string;
  sectionsTemplate?: TemplateSectionDraft[];
  updatedAt?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  read: boolean;
  route: NavRoute;
  assignmentId?: string;
}

export const DOC_TEMPLATES: DocumentTemplateConfig[] = [
  {
    index: 1,
    name: 'Kartu Penugasan & Surat Pengantar',
    shortName: 'Kartu Penugasan',
    subtitle: 'Format .docx · KMA 04 & Surat Pengantar',
    templateVersion: 'TPL-KP-v3.0',
    group: 'primary',
    enabled: true,
    headerTitle: 'KARTU PENUGASAN',
    openingText:
      'Format KMA 04 Kartu Penugasan Inspektorat Daerah Kabupaten Sumedang lengkap dengan rincian auditi, susunan tim, anggaran, dan halaman Surat Pengantar.',
    closingNote:
      'Usulan Kartu Penugasan sebanyak 1 (satu) eksemplar untuk dijadikan dasar penetapan Surat Penugasan.',
  },
  {
    index: 2,
    name: 'Surat Perintah (SP)',
    shortName: 'Surat Perintah',
    subtitle: 'Format .docx · TTE BSrE & Catatan UPG',
    templateVersion: 'TPL-SP-v3.0',
    group: 'primary',
    enabled: true,
    headerTitle: 'SURAT PERINTAH',
    openingText:
      'Dalam rangka penegakan integritas, untuk tidak menerima gratifikasi dan jika dalam keadaan tidak bisa menolak, maka harap segera melaporkan kepada Unit Pengendalian Gratifikasi (UPG).',
    closingNote:
      'Demikian Surat Perintah ini, agar dilaksanakan sebagaimana mestinya dengan penuh tanggung jawab.',
  },
  {
    index: 3,
    name: 'SPPD Depan',
    shortName: 'SPPD Depan',
    subtitle: 'Format .docx · Format 10 Poin SPD',
    templateVersion: 'TPL-SPPD-v3.0',
    group: 'primary',
    enabled: true,
    headerTitle: 'SURAT PERJALANAN DINAS (SPD)',
    openingText:
      'Surat Perjalanan Dinas (SPD) 10 poin dengan penandatangan Kuasa Pengguna Anggaran (Sekretaris Inspektorat Daerah Kabupaten Sumedang).',
    closingNote:
      'Pembebanan anggaran pada Instansi Inspektorat Daerah Kabupaten Sumedang sesuai kode akun anggaran yang berlaku.',
  },
  {
    index: 4,
    name: 'SPPD Belakang',
    shortName: 'SPPD Belakang',
    subtitle: 'Format .docx · Lembar Visum Romawi I–VII',
    templateVersion: 'TPL-SPPD-B-v3.0',
    group: 'primary',
    enabled: true,
    headerTitle: 'LEMBAR VISUM SPPD (BELAKANG)',
    openingText:
      'Lembar pencatatan keberangkatan, kedatangan, dan pengesahan pejabat (Romawi I–VII) pada setiap tujuan OPD.',
    closingNote:
      'Telah diperiksa dengan keterangan bahwa perjalanan tersebut atas perintahnya dan semata-mata untuk kepentingan jabatan dalam waktu yang sesingkat-singkatnya.',
  },
  {
    index: 5,
    name: 'Review Sheet Inspektur',
    shortName: 'RS Inspektur',
    subtitle: 'Format .docx · Header Kuning per OPD',
    templateVersion: 'TPL-RS-INS-v3.0',
    group: 'purple',
    enabled: true,
    headerTitle: 'REVIEW SHEET',
    openingText:
      'Lembar reviu Inspektur Daerah Kabupaten Sumedang dengan header kuning (Nomor Urut, Reference, Permasalahan, Penyelesaian).',
    closingNote:
      'INSPEKTUR DAERAH KABUPATEN SUMEDANG',
  },
  {
    index: 6,
    name: 'Review Sheet Pengendali Mutu',
    shortName: 'RS Pengendali Mutu',
    subtitle: 'Format .docx · Header Putih/Abu per OPD',
    templateVersion: 'TPL-RS-PM-v3.0',
    group: 'purple',
    enabled: true,
    headerTitle: 'REVIEW SHEET',
    openingText:
      'Lembar reviu Pengendali Mutu (Inspektur Pembantu) dengan header putih/abu muda (Nomor Urut, Reference, Permasalahan, Penyelesaian).',
    closingNote:
      'PENGENDALI MUTU',
  },
  {
    index: 7,
    name: 'Review Sheet Pengendali Teknis',
    shortName: 'RS Pengendali Teknis',
    subtitle: 'Format .docx · Header Hijau per OPD',
    templateVersion: 'TPL-RS-PT-v3.0',
    group: 'purple',
    enabled: true,
    headerTitle: 'REVIEW SHEET',
    openingText:
      'Lembar reviu Pengendali Teknis dengan header hijau (Nomor Urut, Reference, Permasalahan, Penyelesaian).',
    closingNote:
      'PENGENDALI TEKNIS',
  },
  {
    index: 8,
    name: 'SPTJMB',
    shortName: 'SPTJMB',
    subtitle: 'Format .docx · Tanggung Jawab Mutlak Bersama',
    templateVersion: 'TPL-SPTJMB-v3.0',
    group: 'cyan',
    enabled: true,
    headerTitle: 'SURAT PERNYATAAN TANGGUNG JAWAB MUTLAK BERSAMA (SPTJMB)',
    openingText: 'Kami yang bertandatangan di bawah ini menyatakan bahwa :',
    closingNote:
      'Demikian Surat Pernyataan Tanggung Jawab Mutlak Bersama (SPTJMB) ini kami buat, untuk digunakan sebagaimana mestinya.',
  },
  {
    index: 9,
    name: 'Dokumen PIA',
    shortName: 'Dokumen PIA',
    subtitle: 'Format .docx · Nota Dinas & Laporan Hasil Telaah PIA',
    templateVersion: 'TPL-PIA-v2.0',
    group: 'cyan',
    enabled: true,
    headerTitle: 'NOTA DINAS PENGEMBANGAN INFORMASI AWAL (PIA)',
    openingText:
      'Menindaklanjuti disposisi Inspektur Daerah Kabupaten Sumedang atas Surat Aduan/Permintaan/Rencana Pengawasan, dengan ini kami sampaikan hasil telaah/Pengembangan Informasi Awal (PIA) dengan ikhtisar sebagaimana terlampir.',
    closingNote:
      'Demikian Nota Dinas dan Laporan Hasil Telaah Pengembangan Informasi Awal ini disampaikan. Atas perkenan dan arahan Bapak Inspektur Daerah Kabupaten Sumedang, kami mengucapkan terima kasih.',
    sectionsTemplate: [
      {
        key: 'nd_isu',
        label: '1.a Identifikasi Isu / Permasalahan',
        content:
          'Uraikan isu utama, permasalahan, atau latar belakang aduan/permintaan/rencana pengawasan yang perlu diuji secara awal.',
      },
      {
        key: 'nd_dasar',
        label: '1.b Dasar Aduan / Permintaan',
        content:
          'Surat Permintaan/Aduan/PKPT Inspektorat Daerah Kabupaten Sumedang beserta nomor dan tanggal disposisi.',
      },
      {
        key: 'nd_klien',
        label: '1.d Informasi Klien (Tupoksi, Proses Bisnis, Sastra, Mandat)',
        content:
          'Ringkasan tugas pokok dan fungsi klien, proses bisnis terkait, sasaran strategis terdampak, serta ekspektasi/mandat pimpinan dan pemerintah pusat.',
      },
      {
        key: 'nd_risiko',
        label: '1.e Risiko Klien / Proses Bisnis / Fokus Pengawasan',
        content:
          'Identifikasi risiko kunci pada proses bisnis/program/kegiatan yang berpotensi menghambat pencapaian tujuan atau menimbulkan penyimpangan.',
      },
      {
        key: 'nd_hasil_sebelumnya',
        label: '1.f Hasil Pengawasan Sebelumnya',
        content:
          'Ringkasan temuan, rekomendasi, atau status tindak lanjut hasil pengawasan APIP/BPK periode sebelumnya yang relevan.',
      },
      {
        key: 'nd_data_lain',
        label: '1.g Data & Informasi Lain yang Relevan',
        content:
          'Data keuangan, kontrak, laporan kinerja, atau dokumen pendukung lain yang berkaitan dengan objek dan fokus pengawasan.',
      },
      {
        key: 'nd_kriteria_adm',
        label: '2.a Penilaian Aspek Administratif & Standar',
        content:
          'Sumber Permintaan: Ya | Kesesuaian Kebijakan/PKPT: Ya | Pemenuhan Kriteria Standar: Ya | Kriteria Administratif: Ya | Dalam Proses Hukum: Tidak | Audit Investigatif/Tujuan Tertentu: Tidak',
      },
      {
        key: 'nd_kriteria_substantif',
        label: '2.b Penilaian Aspek Substantif & Kesiapan SDM',
        content:
          'Masuk Ruang Lingkup APIP: Ya | Proses Bisnis: Perencanaan, Pelaksanaan & Pertanggungjawaban | Ruang Lingkup: Seluruh tahapan utama | Kesiapan Kompetensi SDM: Ya, tersedia auditor bersertifikat',
      },
      {
        key: 'nd_usulan',
        label: '3. Usulan Rencana Tindak (Nota Dinas)',
        content:
          'Berdasarkan hasil telaah tersebut, pemenuhan informasi awal pengawasan kriteria administratif dan substantif telah terpenuhi sehingga layak diusulkan untuk dilakukan pengawasan sesuai jadwal PKPT.',
      },
      {
        key: 'lht_dasar',
        label: 'LHT A. Dasar Telaah',
        content:
          '1. Peraturan Bupati tentang SOTK Inspektorat Daerah Kabupaten Sumedang.\n2. Keputusan Bupati tentang Kebijakan Pengawasan / PKPT Inspektorat Daerah Kabupaten Sumedang.\n3. Nota Dinas / Disposisi Inspektur Daerah terkait pelaksanaan telaah PIA.',
      },
      {
        key: 'lht_sasaran_ruang_lingkup',
        label: 'LHT B. Sasaran dan Ruang Lingkup',
        content:
          'Sasaran telaah PIA adalah menilai apakah rencana/permintaan kegiatan pengawasan dapat dipenuhi atau tidak dapat dipenuhi berdasarkan informasi klien, isu strategis, mandat pengawasan, dan hasil pengawasan sebelumnya.',
      },
      {
        key: 'lht_fokus_hipotesis',
        label: 'LHT C.2 Informasi Fokus & Hipotesis Awal',
        content:
          'Informasi hasil pengawasan yang diharapkan beserta hipotesis awal permasalahan yang akan diverifikasi pada tahap pelaksanaan.',
      },
      {
        key: 'lht_kak_penjaminan',
        label: 'LHT C.4 Desain Kerangka Acuan Kerja Penjaminan Kualitas',
        content:
          'a. Tujuan dan ruang lingkup penugasan pengawasan\nb. Fokus, lokus, dan tempus\nc. Alokasi sumber daya dan kompetensi tim\nd. Risiko penugasan dan batasan tanggung jawab',
      },
      {
        key: 'lht_simpulan',
        label: 'LHT D. Simpulan dan Usulan Tindak Lanjut',
        content:
          'Rencana kegiatan pengawasan telah memenuhi kriteria yang ditetapkan dan dapat ditindaklanjuti ke tahap penyusunan Desain Penugasan Pengawasan (DPP).',
      },
    ],
  },
  {
    index: 10,
    name: 'Dokumen DPP',
    shortName: 'Dokumen DPP',
    subtitle: 'Format .docx · Desain Penugasan Pengawasan (A–G)',
    templateVersion: 'TPL-DPP-v2.0',
    group: 'cyan',
    enabled: true,
    headerTitle: 'DESAIN PENUGASAN PENGAWASAN',
    openingText:
      'Sesuai dengan hasil Pengembangan Informasi Awal (PIA) atas rencana penugasan dimaksud, kami menyusun Desain Penugasan Pengawasan (DPP) sebagai panduan perencanaan dan pelaksanaan penugasan dengan uraian sebagai berikut:',
    closingNote:
      'Demikian Desain Penugasan Pengawasan ini disusun sebagai acuan dalam pelaksanaan penugasan. Apabila selama pelaksanaan terdapat perubahan kondisi, informasi, atau risiko yang memengaruhi tujuan dan ruang lingkup penugasan, desain penugasan dapat disesuaikan berdasarkan pertimbangan profesional dan persetujuan pejabat yang berwenang.',
    sectionsTemplate: [
      {
        key: 'dpp_hasil_diharapkan',
        label: 'B. Informasi Hasil Pengawasan yang Diharapkan',
        content:
          'Narasi ruang lingkup, tujuan, sasaran, dan informasi hasil pengawasan yang diharapkan diperoleh sesuai hasil Pengembangan Informasi Awal (PIA).',
      },
      {
        key: 'dpp_strategi',
        label: 'C.1 Strategi Perangkat Daerah / Entitas',
        content:
          'Kebijakan atau arah utama perangkat daerah/entitas yang berkaitan dengan objek penugasan berdasarkan RPJMD, Renstra, Renja, dan kebijakan sektoral relevan.',
      },
      {
        key: 'dpp_tujuan',
        label: 'C.2 Tujuan & Indikator Kinerja Entitas',
        content:
          'Hasil yang ingin dicapai oleh perangkat daerah/entitas, termasuk sasaran, indikator, atau target kinerja berdasarkan Renstra, Perjanjian Kinerja, dan RKA/DPA.',
      },
      {
        key: 'dpp_proses_bisnis',
        label: 'C.3 Proses Bisnis Utama',
        content:
          'Alur pelaksanaan kegiatan dari awal sampai akhir, pihak yang terlibat, dokumen atau sistem yang digunakan, serta titik proses yang memerlukan perhatian khusus.',
      },
      {
        key: 'dpp_risiko_entitas',
        label: 'C.4 Risiko Perangkat Daerah / Entitas',
        content:
          'Kemungkinan permasalahan yang dapat menghambat pencapaian tujuan beserta penyebab, dampak, dan pengendalian yang telah dilakukan berdasarkan Register Risiko.',
      },
      {
        key: 'dpp_fokus_lokus_tempus',
        label: 'D. Fokus, Lokus dan Tempus Penugasan',
        content:
          'Fokus: Aspek utama program/kegiatan/proses bisnis yang diawasi.\nLokus: Perangkat daerah/unit kerja/lokasi objek pengawasan.\nTempus: Periode tahun anggaran dan rentang waktu kejadian yang diuji.',
      },
      {
        key: 'dpp_kompetensi',
        label: 'E. Kompetensi Tim yang Dibutuhkan',
        content:
          'Auditor bersertifikat JFA/CGAA atau kompetensi teknis sesuai bidang pengawasan, pengadaan barang/jasa, atau keuangan daerah.',
      },
      {
        key: 'dpp_risiko_mitigasi',
        label: 'F.1 Risiko Penugasan & Strategi Mitigasi (format: Risiko => Mitigasi per baris)',
        content:
          'Data dan dokumen yang disampaikan tidak lengkap atau terlambat => Meminta data lebih awal, menetapkan batas waktu penyampaian, dan menggunakan sumber data alternatif yang sah.\nKeterbatasan waktu pelaksanaan lapangan => Menyusun prioritas pengujian berbasis risiko dan membagi penugasan kertas kerja secara proporsional.',
      },
      {
        key: 'dpp_batasan',
        label: 'F.2 Batasan Tanggung Jawab Tim Pengawasan',
        content:
          '1. Tim pengawasan bertanggung jawab melaksanakan penugasan sesuai tujuan, ruang lingkup, metodologi, standar, kode etik, dan waktu yang ditetapkan.\n2. Perangkat daerah/entitas bertanggung jawab atas kelengkapan, keabsahan, dan ketepatan data, dokumen, informasi, serta keterangan yang disampaikan kepada tim.\n3. Simpulan hasil pengawasan disusun berdasarkan bukti diperoleh selama penugasan dan terbatas pada fokus, lokus, serta tempus yang ditetapkan.',
      },
      {
        key: 'dpp_metodologi',
        label: 'G.1 Metodologi Pengawasan',
        content:
          'Metodologi ditetapkan dengan mempertimbangkan tujuan penugasan, informasi hasil pengawasan yang dibutuhkan, risiko, fokus/lokus/tempus, serta ketersediaan bukti melalui penelaahan dokumen, analisis data, klarifikasi, konfirmasi, perhitungan ulang, uji petik, dan observasi lapangan.',
      },
      {
        key: 'dpp_tujuan_tentatif',
        label: 'G.2 Tujuan Tentatif (TAO / TRO / TEO / TMO)',
        content:
          '1. Menilai apakah kebijakan, proses bisnis, dan pengendalian intern telah memadai serta dilaksanakan sesuai ketentuan peraturan perundang-undangan.\n2. Menelaah kelengkapan bukti pertanggungjawaban, efisiensi, dan efektivitas pelaksanaan program/kegiatan.',
      },
    ],
  },
];

// ============================================================
// MODUL KENDALI MUTU (KM)
// ============================================================

export type KmDocumentStage = 'PERENCANAAN' | 'PELAKSANAAN' | 'PELAPORAN';

export type KmDocumentStatus =
  | 'BELUM_ADA'
  | 'DRAFT'
  | 'DIUPLOAD'
  | 'DIREVIEW'
  | 'PERLU_PERBAIKAN'
  | 'REVISI'
  | 'REVIEW_ULANG'
  | 'DISETUJUI'
  | 'FINAL';

export type KmReviewStatus =
  | 'DISETUJUI'
  | 'PERLU_PERBAIKAN'
  | 'TIDAK_SESUAI'
  | 'REVIEW_ULANG';

export interface KmDocumentRequirement {
  id: string;
  code: string;
  name: string;
  stage: KmDocumentStage;
  categoryName?: string;
  inspectionType?: string;
  appliesTo?: string;
  isMandatory: boolean;
  requiresReview?: boolean;
  requiresApproval?: boolean;
  sortOrder: number;
  description: string;
  allowedExtensions: string[];
  maxFileSizeMb: number;
  isActive: boolean;
  updatedAt?: string;
  sampleTemplateFileName?: string;
  sampleTemplateMimeType?: string;
  sampleTemplateSizeBytes?: number;
  sampleTemplateDataUrl?: string;
  sampleTemplateUploadedAt?: string;
  sampleTemplateUploadedBy?: string;
}

export interface KmDocumentVersion {
  id: string;
  versionNumber: number;
  versionLabel: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  changeNotes: string;
  uploadedBy: string;
  uploadedByRole: string;
  uploadedAt: string;
}

export interface KmDocumentReview {
  id: string;
  versionNumber: number;
  reviewerName: string;
  reviewerRole: string;
  status: KmReviewStatus;
  notes: string;
  recommendation?: string;
  reviewedAt: string;
}

export interface KmAssignmentDocument {
  id: string;
  assignmentId: string;
  requirementId: string;
  requirementCode: string;
  requirementName: string;
  stage: KmDocumentStage;
  isMandatory: boolean;
  status: KmDocumentStatus;
  documentNumber?: string;
  documentDate?: string;
  title?: string;
  description?: string;
  currentVersion: number;
  currentFileName?: string;
  currentFileSizeBytes?: number;
  currentMimeType?: string;
  lastUploadedBy?: string;
  lastUploadedAt?: string;
  lastReviewedBy?: string;
  lastReviewedAt?: string;
  lastReviewNotes?: string;
  approvedBy?: string;
  approvedAt?: string;
  finalizedBy?: string;
  finalizedAt?: string;
  isLocked: boolean;
  versions: KmDocumentVersion[];
  reviews: KmDocumentReview[];
  updatedAt: string;
}

export interface KmDocumentKpi {
  totalRequired: number;
  mandatoryRequired: number;
  mandatoryAvailable: number;
  mandatoryFinal: number;
  availableCount: number;
  finalCount: number;
  needsRevisionCount: number;
  notYetAvailableCount: number;
  reviewQueueCount: number;
  completenessRate: number;
  availabilityRate: number;
  statusCategory: 'LENGKAP' | 'HAMPIR_LENGKAP' | 'BELUM_LENGKAP' | 'KRITIS';
}

export interface KmUploadPayload {
  assignmentId: string;
  requirementId: string;
  documentNumber?: string;
  documentDate?: string;
  title?: string;
  description?: string;
  changeNotes: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  fileObj?: File | null;
}

export interface KmReviewPayload {
  assignmentId: string;
  requirementId: string;
  status: KmReviewStatus;
  notes: string;
  recommendation?: string;
}

