import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_ROLE_PERMISSIONS,
  INITIAL_ASSIGNMENTS,
  INITIAL_AUDIT_LOGS,
  INITIAL_DOCUMENTS,
  INITIAL_MASTER_JABATAN,
  INITIAL_MASTER_JENIS_PENGAWASAN,
  INITIAL_MASTER_OPD,
  INITIAL_MASTER_PANGKAT,
  INITIAL_MASTER_PEGAWAI,
  INITIAL_MASTER_PENANGGUNG_JAWAB,
  INITIAL_NOTIFICATIONS,
  INITIAL_PKPT_PROGRAMS,
  INITIAL_RANWAS_PLANS,
  INITIAL_SETTINGS,
  USER_PROFILES,
} from '../data/seedData';
import {
  AppSettings,
  AssignmentRecord,
  AssignmentStatus,
  AuditiCategory,
  BackupPayload,
  DOC_TEMPLATES,
  DocumentTemplateConfig,
  GeneratedDocument,
  IrbanCode,
  KmAssignmentDocument,
  KmDocumentRequirement,
  KmReviewPayload,
  KmUploadPayload,
  MasterJabatan,
  MasterJenisPengawasan,
  MasterOpd,
  MasterPangkat,
  MasterPegawai,
  MasterPenanggungJawab,
  NavRoute,
  NotificationItem,
  OpdTarget,
  PermissionKey,
  PkptProgram,
  RanwasPlan,
  RolePermissionMap,
  SystemAuditCategory,
  SystemAuditLog,
  UserProfile,
  UserRole,
  VerificationChecklist,
} from '../types';
import {
  buildInitialKmDocuments,
  INITIAL_KM_REQUIREMENTS,
  KM_REVIEW_TO_DOC_STATUS,
} from '../modules/kendali-mutu/kmSeeds';
import { cacheKmSessionFile } from '../modules/kendali-mutu/fileSessionCache';
import { User } from 'firebase/auth';
import { formatNowTimestampId, formatSpNumber } from '../utils/dateUtils';
import { buildDocxBlob, generateAndDownloadDocx } from '../utils/docxGenerator';
import {
  bundleBlobsAsZip,
  isDocxDataUrl,
  triggerBlobDownload,
} from '../utils/docxTemplateFiller';
import {
  inferCategoryFromName,
  normalizeJenjang,
  normalizeStatusSekolah,
} from '../utils/masterDataImport';
import {
  applyOfficialPenanggungJawab,
  ensureCanonicalPenanggungJawab,
  normalizePenanggungJawabOrder,
  syncPenanggungJawabFromPegawai,
} from '../utils/penanggungJawabMapping';
import {
  syncJabatanFromPegawai,
  syncPangkatFromPegawai,
} from '../utils/jabatanPangkatSync';
import {
  buildRoleLabel,
  makeInitials,
  ROLE_AVATAR_COLOR,
  syncUserProfilesFromPegawai,
} from '../utils/userProfilesSync';
import {
  checkPermission,
  checkRouteAccess,
  isAdminOnlyRoute,
  sanitizeRolePermissions,
} from '../utils/accessControl';
import {
  clearDriveTokenOnly,
  getAccessToken,
  googleSignIn,
  initAuth,
  initAuthUser,
  logoutGoogle,
  signInCloudUser,
} from '../services/googleAuth';
import {
  chunkMasterOpd,
  computeAssetFingerprint,
  getKmTemplateAssetKey,
  getTemplateAssetKey,
  KOP_ASSET_KEY,
  LIST_SECTION_IDS,
  ListSectionId,
  loadWorkspaceFromCloud,
  LOGO_ASSET_KEY,
  MAP_SECTION_IDS,
  sanitizeDocTemplatesForCloud,
  sanitizeKmRequirementsForCloud,
  sanitizeSettingsForCloud,
  saveAssetChunks,
  saveListSection,
  saveMapSection,
  saveOpdChunks,
  saveWorkspaceMeta,
  SectionId,
  stripUndefined,
  subscribeWorkspaceUpdates,
} from '../services/firestoreSync';
import {
  dataUrlToBlob,
  deleteDriveFile,
  DriveFileItem,
  findOrCreateFolder,
  listFolderFiles,
  uploadBlobToDrive,
} from '../services/googleDrive';

const STORAGE_KEY = 'apip_sumedang_state_v1';
const THEME_STORAGE_KEY = 'apip_sumedang_theme_v1';
const SESSION_STORAGE_KEY = 'apip_sumedang_session_v1';
const RECOVERY_KEY = 'apip_sumedang_opd_recovery_v1';
const FULL_ENTITIES_SEED_KEY = 'apip_sumedang_full_entities_v1';
const FULL_DESA_SEED_KEY = 'apip_sumedang_full_desa_v1';
const FULL_BUMDES_KDKMP_SEED_KEY = 'apip_sumedang_bumdes_kdkmp_v1';
const PJ_MAPPING_SYNC_KEY = 'apip_sumedang_pj_mapping_v1';
const DEFAULT_RESTORE_CATEGORIES: AuditiCategory[] = [
  'Pemda',
  'OPD',
  'BUMD',
  'BLUD',
  'Kelurahan',
  'Desa',
  'BUM Desa',
  'BUM Desa Bersama',
  'KDKMP',
  'Sekolah Formal',
];

function normalizeEntityNameKey(
  kategori: AuditiCategory,
  nama: string,
  kecamatan?: string
): string {
  const cleanName = nama.trim().toLowerCase().replace(/\s+/g, ' ');
  if (
    kategori === 'Desa' ||
    kategori === 'Kelurahan' ||
    kategori === 'BUM Desa' ||
    kategori === 'BUM Desa Bersama' ||
    kategori === 'KDKMP'
  ) {
    const cleanKec = (kecamatan || '').trim().toLowerCase().replace(/\s+/g, ' ');
    return `${kategori}::${cleanKec}::${cleanName}`;
  }
  return `${kategori}::${cleanName}`;
}

function normalizeDocTemplates(raw?: Partial<DocumentTemplateConfig>[]): DocumentTemplateConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) return DOC_TEMPLATES.map((t) => ({ ...t }));
  return DOC_TEMPLATES.map((def) => {
    const found = raw.find((item) => item && item.index === def.index);
    if (!found) return { ...def };
    return {
      ...def,
      ...found,
      index: def.index,
      group: def.group,
      enabled: typeof found.enabled === 'boolean' ? found.enabled : true,
      name: typeof found.name === 'string' && found.name.trim() ? found.name.trim() : def.name,
      shortName:
        typeof found.shortName === 'string' && found.shortName.trim()
          ? found.shortName.trim()
          : def.shortName,
      subtitle:
        typeof found.subtitle === 'string' && found.subtitle.trim()
          ? found.subtitle.trim()
          : def.subtitle,
      templateVersion:
        typeof found.templateVersion === 'string' && found.templateVersion.trim()
          ? found.templateVersion.trim()
          : def.templateVersion,
      headerTitle:
        typeof found.headerTitle === 'string' && found.headerTitle.trim()
          ? found.headerTitle.trim()
          : def.headerTitle,
      openingText: typeof found.openingText === 'string' ? found.openingText : def.openingText,
      closingNote: typeof found.closingNote === 'string' ? found.closingNote : def.closingNote,
      sectionsTemplate: def.sectionsTemplate
        ? def.sectionsTemplate.map((defSec) => {
            const match = Array.isArray(found.sectionsTemplate)
              ? found.sectionsTemplate.find((s) => s && s.key === defSec.key)
              : undefined;
            return {
              key: defSec.key,
              label: match?.label?.trim() || defSec.label,
              content: typeof match?.content === 'string' ? match.content : defSec.content,
            };
          })
        : found.sectionsTemplate,
    };
  });
}

function mergeMissingSeedOpd(
  current: MasterOpd[],
  categories: AuditiCategory[]
): { next: MasterOpd[]; restoredCount: number; restoredCategories: AuditiCategory[] } {
  const targetSet = new Set<AuditiCategory>(categories);
  const existingIds = new Set(current.map((o) => o.id));
  const existingCodes = new Set(current.map((o) => o.kode.trim().toLowerCase()));
  const existingNpsns = new Set(
    current.map((o) => (o.npsn || '').trim().toLowerCase()).filter(Boolean)
  );
  const existingNames = new Set(
    current.map((o) => normalizeEntityNameKey(o.kategori, o.nama, o.kecamatan))
  );

  const missing: MasterOpd[] = [];
  const restoredCatSet = new Set<AuditiCategory>();

  INITIAL_MASTER_OPD.forEach((seed) => {
    if (!targetSet.has(seed.kategori)) return;
    const seedCode = seed.kode.trim().toLowerCase();
    const seedNpsn = (seed.npsn || '').trim().toLowerCase();
    const seedNameKey = normalizeEntityNameKey(seed.kategori, seed.nama, seed.kecamatan);
    const alreadyExists =
      existingIds.has(seed.id) ||
      existingCodes.has(seedCode) ||
      (seedNpsn !== '' && existingNpsns.has(seedNpsn)) ||
      existingNames.has(seedNameKey);
    if (!alreadyExists) {
      missing.push(normalizeMasterOpd(seed));
      restoredCatSet.add(seed.kategori);
    }
  });

  if (missing.length === 0) {
    return { next: current, restoredCount: 0, restoredCategories: [] };
  }

  return {
    next: [...missing, ...current],
    restoredCount: missing.length,
    restoredCategories: Array.from(restoredCatSet),
  };
}

const MAX_AUDIT_LOGS = 500;

function normalizeLegacyRole(raw?: string): UserRole {
  if (raw === 'Admin' || raw === 'Administrator' || raw === 'Administrator Sistem') return 'Admin';
  if (raw === 'Inspektur' || raw === 'Inspektur Daerah') return 'Inspektur';
  if (raw === 'Irban' || raw === 'Irban Wilayah') return 'Irban';
  if (raw === 'Pengendali Teknis' || raw === 'Operator Penugasan') return 'Pengendali Teknis';
  if (raw === 'Ketua Tim' || raw === 'Pengusul') return 'Ketua Tim';
  if (raw === 'Anggota') return 'Anggota';
  return 'Ketua Tim';
}

function normalizeUserProfiles(raw?: UserProfile[]): UserProfile[] {
  if (!Array.isArray(raw) || raw.length === 0) return USER_PROFILES;
  const normalized = raw.map((u) => {
    const role = normalizeLegacyRole(u.role as unknown as string);
    return {
      ...u,
      role,
      roleLabel: u.roleLabel || buildRoleLabel(role, u.irban),
    };
  });
  const hasAdmin = normalized.some((u) => u.role === 'Admin');
  if (!hasAdmin) {
    const defaultAdmin = USER_PROFILES.find((u) => u.role === 'Admin');
    if (defaultAdmin) {
      return [defaultAdmin, ...normalized];
    }
  }
  return normalized;
}

function normalizeRolePermissions(raw?: Partial<RolePermissionMap>): RolePermissionMap {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ROLE_PERMISSIONS };
  const roles: UserRole[] = [
    'Admin',
    'Inspektur',
    'Irban',
    'Pengendali Teknis',
    'Ketua Tim',
    'Anggota',
  ];
  const result = { ...DEFAULT_ROLE_PERMISSIONS };
  roles.forEach((r) => {
    if (Array.isArray(raw[r])) {
      result[r] = Array.from(new Set(raw[r]!));
    }
  });
  // Migrasi kompatibilitas mundur: jika kunci hak akses halaman baru belum pernah tersimpan di role mana pun,
  // berikan nilai default agar pengguna lama tidak tiba-tiba kehilangan akses ke halaman yang sudah ada.
  const migratedKeys: PermissionKey[] = [
    'view_dashboard',
    'manage_pkpt',
    'manage_ranwas',
    'manage_km',
    'view_daftar',
    'view_arsip',
    'view_master_dokumen',
    'manage_master_dokumen',
  ];
  migratedKeys.forEach((key) => {
    const existsAnywhere = roles.some((r) => Array.isArray(raw[r]) && raw[r]!.includes(key));
    if (!existsAnywhere) {
      roles.forEach((r) => {
        if (DEFAULT_ROLE_PERMISSIONS[r].includes(key) && !result[r].includes(key)) {
          result[r] = [...result[r], key];
        }
      });
    }
  });
  if (!result.Admin.includes('manage_settings')) {
    result.Admin = [...result.Admin, 'manage_settings'];
  }
  return sanitizeRolePermissions(result);
}

interface PersistedState {
  assignments: AssignmentRecord[];
  documents: GeneratedDocument[];
  pkptItems: PkptProgram[];
  ranwasItems: RanwasPlan[];
  kmRequirements: KmDocumentRequirement[];
  kmDocuments: KmAssignmentDocument[];
  masterOpd: MasterOpd[];
  masterPegawai: MasterPegawai[];
  masterJenisPengawasan: MasterJenisPengawasan[];
  masterPenanggungJawab: MasterPenanggungJawab[];
  masterJabatan: MasterJabatan[];
  masterPangkat: MasterPangkat[];
  settings: AppSettings;
  notifications: NotificationItem[];
  activeUserId: string;
  tahunAnggaran: number;
  userProfiles: UserProfile[];
  rolePermissions: RolePermissionMap;
  auditLogs: SystemAuditLog[];
  docTemplates: DocumentTemplateConfig[];
}

function normalizeSettings(raw?: Partial<AppSettings>): AppSettings {
  const merged: AppSettings = { ...INITIAL_SETTINGS, ...(raw || {}) };
  const startRaw = Number(merged.tahunAnggaranMulai);
  const endRaw = Number(merged.tahunAnggaranSelesai);
  const mulai =
    Number.isFinite(startRaw) && startRaw >= 2000 && startRaw <= 2100
      ? Math.floor(startRaw)
      : INITIAL_SETTINGS.tahunAnggaranMulai;
  const selesai =
    Number.isFinite(endRaw) && endRaw >= mulai && endRaw <= 2100
      ? Math.floor(endRaw)
      : Math.max(mulai, INITIAL_SETTINGS.tahunAnggaranSelesai);
  const defRaw = Number(merged.defaultTahunAnggaran);
  const defaultTahun =
    Number.isFinite(defRaw) && defRaw >= mulai && defRaw <= selesai
      ? Math.floor(defRaw)
      : mulai;
  return {
    ...merged,
    tahunAnggaranMulai: mulai,
    tahunAnggaranSelesai: selesai,
    defaultTahunAnggaran: defaultTahun,
  };
}

function inferKecamatan(nama: string, alamat: string): string {
  const nameMatch = nama.match(/\b(?:kec\.?|kecamatan)\s+([a-zA-Z\s]+)$/i);
  if (nameMatch) return nameMatch[1].trim();
  const addrMatch = alamat.match(/\b(?:kec\.?|kecamatan)\s+([^,]+)/i);
  if (addrMatch) return addrMatch[1].trim();
  return '';
}

function inferPaudJenjang(nama: string): string {
  const s = nama.toLowerCase();
  if (/\btk\b|taman kanak/.test(s)) return 'TK';
  if (/\bkb\b|kelompok bermain/.test(s)) return 'KB';
  if (/\btpa\b|penitipan anak/.test(s)) return 'TPA';
  if (/\bsps\b/.test(s)) return 'SPS';
  if (/\bra\b|raudhatul/.test(s)) return 'RA';
  return 'PAUD';
}

function normalizeMasterOpd(raw: MasterOpd): MasterOpd {
  const rawCat = String(raw.kategori || '');
  const upperCat = rawCat.toUpperCase().trim();
  const isLegacySchool = upperCat === 'SD' || upperCat === 'SMP' || upperCat === 'SEKOLAH FORMAL';
  const kategori = isLegacySchool
    ? 'Sekolah Formal'
    : raw.kategori || inferCategoryFromName(raw.nama || '');

  const inferredKec = raw.kecamatan || inferKecamatan(raw.nama || '', raw.alamat || '');

  if (kategori === 'Sekolah Formal') {
    return {
      ...raw,
      kategori: 'Sekolah Formal',
      npsn: raw.npsn || raw.kode || '',
      jenjang:
        raw.jenjang ||
        normalizeJenjang(upperCat === 'SD' || upperCat === 'SMP' ? upperCat : '', raw.nama || ''),
      statusSekolah: raw.statusSekolah || normalizeStatusSekolah('', raw.nama || ''),
      desa: raw.desa || '-',
      kecamatan: inferredKec || '-',
    };
  }

  if (kategori === 'PAUD') {
    return {
      ...raw,
      kategori: 'PAUD',
      npsn: raw.npsn || raw.kode || '',
      jenjang: raw.jenjang || inferPaudJenjang(raw.nama || ''),
      statusSekolah: raw.statusSekolah || normalizeStatusSekolah('', raw.nama || ''),
      desa: raw.desa || '-',
      kecamatan: inferredKec || '-',
    };
  }

  return {
    ...raw,
    kategori,
    kecamatan: inferredKec || raw.kecamatan,
  };
}

export function getTahunAnggaranOptions(
  settings: Pick<AppSettings, 'tahunAnggaranMulai' | 'tahunAnggaranSelesai'>,
  extraYear?: number
): number[] {
  const start = Number.isFinite(settings.tahunAnggaranMulai)
    ? Math.floor(settings.tahunAnggaranMulai)
    : 2027;
  const end = Number.isFinite(settings.tahunAnggaranSelesai)
    ? Math.floor(settings.tahunAnggaranSelesai)
    : 2029;
  const safeEnd = Math.max(start, Math.min(start + 20, end));
  const years: number[] = [];
  for (let y = start; y <= safeEnd; y += 1) {
    years.push(y);
  }
  if (extraYear && Number.isFinite(extraYear) && !years.includes(extraYear)) {
    years.push(extraYear);
    years.sort((a, b) => a - b);
  }
  return years;
}

interface ApipContextValue {
  activeRoute: NavRoute;
  setActiveRoute: (route: NavRoute) => void;
  selectedAssignmentId: string | null;
  setSelectedAssignmentId: (id: string | null) => void;
  editingAssignmentId: string | null;
  setEditingAssignmentId: (id: string | null) => void;
  generatorInitialTab: 'usulan' | 'km24';
  setGeneratorInitialTab: (tab: 'usulan' | 'km24') => void;
  masterDokumenInitialTab: 'km' | 'usulan';
  setMasterDokumenInitialTab: (tab: 'km' | 'usulan') => void;
  tahunAnggaran: number;
  setTahunAnggaran: (year: number) => void;
  activeUser: UserProfile;
  userProfiles: UserProfile[];
  rolePermissions: RolePermissionMap;
  auditLogs: SystemAuditLog[];
  docTemplates: DocumentTemplateConfig[];
  updateDocTemplate: (
    index: number,
    partial: Partial<Omit<DocumentTemplateConfig, 'index' | 'group'>>
  ) => void;
  resetDocTemplates: () => void;
  hasPermission: (perm: PermissionKey) => boolean;
  canAccessRoute: (route: NavRoute) => boolean;
  isAuthenticated: boolean;
  loginAsUser: (userId: string) => void;
  logoutToLanding: () => void;
  switchUser: (userId: string) => void;
  updateRolePermissions: (role: UserRole, permissions: PermissionKey[]) => void;
  resetRolePermissions: () => void;
  addUserProfile: (profile: Omit<UserProfile, 'id' | 'initials' | 'roleLabel' | 'avatarColor'>) => void;
  updateUserProfile: (
    id: string,
    partial: Partial<Pick<UserProfile, 'name' | 'nip' | 'role' | 'irban' | 'password'>>
  ) => void;
  resetUserPassword: (id: string) => void;
  deleteUserProfile: (id: string) => void;
  syncUsersWithPegawai: () => { added: number; updated: number; removed: number };
  addAuditLog: (entry: {
    category: SystemAuditCategory;
    action: string;
    detail: string;
    targetRef?: string;
    irban?: IrbanCode;
  }) => void;
  assignments: AssignmentRecord[];
  documents: GeneratedDocument[];
  pkptItems: PkptProgram[];
  addPkptItem: (item: Omit<PkptProgram, 'id'>) => void;
  updatePkptItem: (id: string, item: Omit<PkptProgram, 'id'>) => void;
  deletePkptItem: (id: string) => void;
  importPkptItems: (
    items: Omit<PkptProgram, 'id'>[],
    mode: 'append' | 'replace'
  ) => { added: number; updated: number };
  ranwasItems: RanwasPlan[];
  addRanwasItem: (item: Omit<RanwasPlan, 'id'>) => RanwasPlan;
  updateRanwasItem: (id: string, partial: Partial<Omit<RanwasPlan, 'id'>>) => void;
  deleteRanwasItem: (id: string) => void;
  convertRanwasToAssignment: (ranwasId: string, submitDirectly?: boolean) => AssignmentRecord | null;
  kmRequirements: KmDocumentRequirement[];
  kmDocuments: KmAssignmentDocument[];
  uploadKmDocument: (payload: KmUploadPayload) => void;
  submitKmReview: (payload: KmReviewPayload) => void;
  approveKmDocument: (assignmentId: string, requirementId: string) => void;
  finalizeKmDocument: (assignmentId: string, requirementId: string) => void;
  createKmRequirement: (
    req: Omit<KmDocumentRequirement, 'id' | 'updatedAt'>
  ) => void;
  updateKmRequirement: (
    id: string,
    partial: Partial<Omit<KmDocumentRequirement, 'id'>>
  ) => void;
  toggleKmRequirementActive: (id: string) => void;
  deleteKmRequirement: (id: string) => void;
  masterOpd: MasterOpd[];
  masterPegawai: MasterPegawai[];
  masterJenisPengawasan: MasterJenisPengawasan[];
  masterPenanggungJawab: MasterPenanggungJawab[];
  masterJabatan: MasterJabatan[];
  masterPangkat: MasterPangkat[];
  settings: AppSettings;
  notifications: NotificationItem[];
  unreadCount: number;
  toast: { message: string; variant: 'success' | 'danger' | 'info' } | null;
  showToast: (message: string, variant?: 'success' | 'danger' | 'info') => void;
  clearToast: () => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  createOrUpdateAssignment: (
    data: Omit<AssignmentRecord, 'id' | 'logs' | 'progressPercent' | 'version'> & {
      id?: string;
      version?: string;
    },
    submitDirectly: boolean
  ) => AssignmentRecord;
  deleteDraft: (id: string) => void;
  verifyAssignment: (
    id: string,
    decision: 'approve' | 'return',
    checklist: VerificationChecklist,
    note: string
  ) => void;
  approveIrban: (id: string, decision: 'approve' | 'return', note: string) => void;
  approveInspektur: (id: string, decision: 'approve' | 'return', note: string) => void;
  issueNomorSp: (id: string, customNomorSp?: string, tanggalSp?: string) => string;
  updateMonitoringProgress: (id: string, progress: number, markDone: boolean, note?: string) => void;
  generateDocument: (
    assignmentId: string,
    docTypeIndex: number,
    autoDownload?: boolean,
    reviewModeOverride?: 'Satu Halaman per OPD' | 'Gabungan Seluruh OPD'
  ) => Promise<GeneratedDocument | null>;
  generateAllDocuments: (
    assignmentId: string,
    reviewModeOverride?: 'Satu Halaman per OPD' | 'Gabungan Seluruh OPD'
  ) => Promise<number>;
  generateKmDocx: (
    assignmentId: string,
    req: KmDocumentRequirement
  ) => Promise<GeneratedDocument | null>;
  generateAllKmDocx: (
    assignmentId: string,
    reqs: KmDocumentRequirement[]
  ) => Promise<number>;
  downloadDocument: (doc: GeneratedDocument) => Promise<void>;
  addMasterOpd: (opd: Omit<MasterOpd, 'id'>) => void;
  updateMasterOpd: (id: string, opd: Omit<MasterOpd, 'id'>) => void;
  importMasterOpd: (
    items: Omit<MasterOpd, 'id'>[],
    mode: 'append' | 'replace',
    replaceCategory?: AuditiCategory
  ) => { added: number; updated: number };
  restoreDefaultOpdCategories: (categories: AuditiCategory[]) => number;
  syncMasterOpdPenanggungJawab: () => number;
  deleteMasterOpd: (id: string) => void;
  addMasterPegawai: (peg: Omit<MasterPegawai, 'id'>) => void;
  updateMasterPegawai: (id: string, peg: Omit<MasterPegawai, 'id'>) => void;
  importMasterPegawai: (
    items: Omit<MasterPegawai, 'id'>[],
    mode: 'append' | 'replace'
  ) => { added: number; updated: number };
  togglePegawaiAktif: (id: string) => void;
  deleteMasterPegawai: (id: string) => void;
  addMasterJenisPengawasan: (item: Omit<MasterJenisPengawasan, 'id'>) => void;
  updateMasterJenisPengawasan: (id: string, item: Omit<MasterJenisPengawasan, 'id'>) => void;
  importMasterJenisPengawasan: (
    items: Omit<MasterJenisPengawasan, 'id'>[],
    mode: 'append' | 'replace'
  ) => { added: number; updated: number };
  toggleJenisPengawasanAktif: (id: string) => void;
  deleteMasterJenisPengawasan: (id: string) => void;
  addMasterPenanggungJawab: (pj: Omit<MasterPenanggungJawab, 'id'>) => void;
  updateMasterPenanggungJawab: (id: string, pj: Omit<MasterPenanggungJawab, 'id'>) => void;
  togglePenanggungJawabAktif: (id: string) => void;
  deleteMasterPenanggungJawab: (id: string) => void;
  syncPenanggungJawabPejabat: () => number;
  addMasterJabatan: (jab: Omit<MasterJabatan, 'id'>) => void;
  updateMasterJabatan: (id: string, jab: Omit<MasterJabatan, 'id'>) => void;
  toggleJabatanAktif: (id: string) => void;
  deleteMasterJabatan: (id: string) => void;
  addMasterPangkat: (pkt: Omit<MasterPangkat, 'id'>) => void;
  updateMasterPangkat: (id: string, pkt: Omit<MasterPangkat, 'id'>) => void;
  togglePangkatAktif: (id: string) => void;
  deleteMasterPangkat: (id: string) => void;
  syncJabatanWithPegawai: () => number;
  syncPangkatWithPegawai: () => number;
  updateSettings: (partial: Partial<AppSettings>) => void;
  resetAllData: () => void;
  clearNonMasterData: (targetYear?: number | 'ALL') => void;
  theme: 'light' | 'dark';
  setTheme: (next: 'light' | 'dark') => void;
  toggleTheme: () => void;
  buildFullBackupPayload: () => BackupPayload;
  downloadFullBackup: () => void;
  backupAllDataToDrive: () => Promise<boolean>;
  restoreFullBackup: (rawData: Partial<PersistedState>) => void;
  getNextNomorRegister: () => string;
  openAssignmentForEdit: (id: string) => void;
  openAssignmentInGenerator: (id: string, tab?: 'usulan' | 'km24') => void;
  openKmGenerator: (assignmentId?: string) => void;
  openMasterDokumenTab: (tab: 'km' | 'usulan') => void;
  // Google Drive integration state & actions
  driveUser: User | null;
  driveConnected: boolean;
  driveLoading: boolean;
  driveFiles: DriveFileItem[];
  driveError: string | null;
  connectGoogleDrive: () => Promise<boolean>;
  disconnectGoogleDrive: () => Promise<void>;
  refreshDriveFiles: (overrideFolderName?: string) => Promise<void>;
  ensureDriveFolder: (folderName?: string) => Promise<DriveFileItem | null>;
  uploadImageSettingToDrive: (kind: 'kop' | 'logo') => Promise<boolean>;
  uploadGeneratedDocToDrive: (doc: GeneratedDocument) => Promise<boolean>;
  removeDriveFile: (fileId: string, fileName: string) => Promise<boolean>;
  // Cloud Sync (Firebase Firestore) cross-device state & actions
  cloudUser: User | null;
  cloudAuthReady: boolean;
  cloudSyncing: boolean;
  cloudSynced: boolean;
  cloudLastSyncedAt: string | null;
  cloudError: string | null;
  connectCloudSync: () => Promise<boolean>;
  disconnectCloudSync: () => Promise<void>;
  syncNowToCloud: () => Promise<boolean>;
}

const ApipContext = createContext<ApipContextValue | null>(null);

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.assignments) && parsed.assignments.length > 0) {
        const normalizedSettings = normalizeSettings(parsed.settings);
        let loadedOpd: MasterOpd[] = Array.isArray(parsed.masterOpd)
          ? parsed.masterOpd.map((o) => normalizeMasterOpd(o))
          : INITIAL_MASTER_OPD;

        // Pemulihan otomatis satu kali untuk kategori bawaan yang kosong akibat replace massal sebelumnya (tanpa menghapus data PAUD/unggahan)
        if (!localStorage.getItem(RECOVERY_KEY)) {
          const emptyCats = DEFAULT_RESTORE_CATEGORIES.filter(
            (cat) => !loadedOpd.some((o) => o.kategori === cat)
          );
          if (emptyCats.length > 0) {
            const recovered = mergeMissingSeedOpd(loadedOpd, emptyCats);
            loadedOpd = recovered.next;
          }
          try {
            localStorage.setItem(RECOVERY_KEY, '1');
          } catch {
            // Ignore storage errors
          }
        }

        // Penggabungan satu kali untuk daftar lengkap 55 OPD, 4 BUMD, dan 37 BLUD (RSUD, Labkesda, 35 Puskesmas) tanpa menghapus data yang sudah ada
        if (!localStorage.getItem(FULL_ENTITIES_SEED_KEY)) {
          const merged = mergeMissingSeedOpd(loadedOpd, ['OPD', 'BUMD', 'BLUD']);
          loadedOpd = merged.next;
          try {
            localStorage.setItem(FULL_ENTITIES_SEED_KEY, '1');
          } catch {
            // Ignore storage errors
          }
        }

        // Penggabungan satu kali untuk daftar lengkap 270 Desa di 26 Kecamatan Kabupaten Sumedang tanpa menghapus data yang sudah ada
        if (!localStorage.getItem(FULL_DESA_SEED_KEY)) {
          const mergedDesa = mergeMissingSeedOpd(loadedOpd, ['Desa']);
          loadedOpd = mergedDesa.next;
          try {
            localStorage.setItem(FULL_DESA_SEED_KEY, '1');
          } catch {
            // Ignore storage errors
          }
        }

        if (!localStorage.getItem(FULL_BUMDES_KDKMP_SEED_KEY)) {
          const mergedNew = mergeMissingSeedOpd(loadedOpd, [
            'Kelurahan',
            'BUM Desa',
            'BUM Desa Bersama',
            'KDKMP',
          ]);
          loadedOpd = mergedNew.next;
          try {
            localStorage.setItem(FULL_BUMDES_KDKMP_SEED_KEY, '1');
          } catch {
            // Ignore storage errors
          }
        }

        // Penyesuaian satu kali Penanggung Jawab (Irban I, II, III) sesuai daftar resmi OPD, BUMD, dan Kecamatan
        if (!localStorage.getItem(PJ_MAPPING_SYNC_KEY)) {
          const synced = applyOfficialPenanggungJawab(loadedOpd);
          loadedOpd = synced.next;
          try {
            localStorage.setItem(PJ_MAPPING_SYNC_KEY, '1');
          } catch {
            // Ignore storage errors
          }
        }

        const loadedPegawai = Array.isArray(parsed.masterPegawai)
          ? parsed.masterPegawai
          : INITIAL_MASTER_PEGAWAI;
        const rawUsers = normalizeUserProfiles(parsed.userProfiles);
        const loadedUsers = syncUserProfilesFromPegawai(rawUsers, loadedPegawai, {
          activeUserId: parsed.activeUserId,
          fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
        }).next;
        const loadedRoles = normalizeRolePermissions(parsed.rolePermissions);
        const loadedDocTemplates = normalizeDocTemplates(parsed.docTemplates);
        const loadedAuditLogs = Array.isArray(parsed.auditLogs)
          ? parsed.auditLogs.slice(0, MAX_AUDIT_LOGS)
          : INITIAL_AUDIT_LOGS;
        const resolvedActiveId =
          parsed.activeUserId && loadedUsers.some((u) => u.id === parsed.activeUserId)
            ? parsed.activeUserId
            : loadedUsers[0].id;
        const basePj =
          Array.isArray(parsed.masterPenanggungJawab) &&
          parsed.masterPenanggungJawab.length > 0
            ? ensureCanonicalPenanggungJawab(
                parsed.masterPenanggungJawab,
                INITIAL_MASTER_PENANGGUNG_JAWAB
              )
            : INITIAL_MASTER_PENANGGUNG_JAWAB;
        const syncedPj = normalizePenanggungJawabOrder(
          syncPenanggungJawabFromPegawai(basePj, loadedPegawai).next
        );
        const baseJabatan =
          Array.isArray(parsed.masterJabatan) && parsed.masterJabatan.length > 0
            ? parsed.masterJabatan
            : INITIAL_MASTER_JABATAN;
        const syncedJabatan = syncJabatanFromPegawai(baseJabatan, loadedPegawai).next;
        const basePangkat =
          Array.isArray(parsed.masterPangkat) && parsed.masterPangkat.length > 0
            ? parsed.masterPangkat
            : INITIAL_MASTER_PANGKAT;
        const syncedPangkat = syncPangkatFromPegawai(basePangkat, loadedPegawai).next;

        return {
          assignments: parsed.assignments,
          documents: Array.isArray(parsed.documents) ? parsed.documents : INITIAL_DOCUMENTS,
          pkptItems:
            Array.isArray(parsed.pkptItems) && parsed.pkptItems.length > 0
              ? parsed.pkptItems
              : INITIAL_PKPT_PROGRAMS,
          ranwasItems:
            Array.isArray(parsed.ranwasItems) && parsed.ranwasItems.length > 0
              ? parsed.ranwasItems
              : INITIAL_RANWAS_PLANS,
          kmRequirements:
            Array.isArray(parsed.kmRequirements) && parsed.kmRequirements.length > 0
              ? parsed.kmRequirements
              : INITIAL_KM_REQUIREMENTS,
          kmDocuments: Array.isArray(parsed.kmDocuments)
            ? parsed.kmDocuments
            : buildInitialKmDocuments(
                parsed.assignments,
                Array.isArray(parsed.kmRequirements) && parsed.kmRequirements.length > 0
                  ? parsed.kmRequirements
                  : INITIAL_KM_REQUIREMENTS
              ),
          masterOpd: loadedOpd,
          masterPegawai: loadedPegawai,
          masterJenisPengawasan: Array.isArray(parsed.masterJenisPengawasan)
            ? parsed.masterJenisPengawasan
            : INITIAL_MASTER_JENIS_PENGAWASAN,
          masterPenanggungJawab: syncedPj,
          masterJabatan: syncedJabatan,
          masterPangkat: syncedPangkat,
          settings: normalizedSettings,
          notifications: Array.isArray(parsed.notifications)
            ? parsed.notifications
            : INITIAL_NOTIFICATIONS,
          activeUserId: resolvedActiveId,
          tahunAnggaran: parsed.tahunAnggaran || normalizedSettings.defaultTahunAnggaran,
          userProfiles: loadedUsers,
          rolePermissions: loadedRoles,
          auditLogs: loadedAuditLogs,
          docTemplates: loadedDocTemplates,
        };
      }
    }
  } catch {
    // Fallback to initial seed data if localStorage is unavailable or malformed
  }
  const defaultUsers = syncUserProfilesFromPegawai(USER_PROFILES, INITIAL_MASTER_PEGAWAI, {
    activeUserId: USER_PROFILES[0].id,
    fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
  }).next;
  return {
    assignments: INITIAL_ASSIGNMENTS,
    documents: INITIAL_DOCUMENTS,
    pkptItems: INITIAL_PKPT_PROGRAMS,
    ranwasItems: INITIAL_RANWAS_PLANS,
    kmRequirements: INITIAL_KM_REQUIREMENTS,
    kmDocuments: buildInitialKmDocuments(INITIAL_ASSIGNMENTS, INITIAL_KM_REQUIREMENTS),
    masterOpd: INITIAL_MASTER_OPD,
    masterPegawai: INITIAL_MASTER_PEGAWAI,
    masterJenisPengawasan: INITIAL_MASTER_JENIS_PENGAWASAN,
    masterPenanggungJawab: INITIAL_MASTER_PENANGGUNG_JAWAB,
    masterJabatan: INITIAL_MASTER_JABATAN,
    masterPangkat: INITIAL_MASTER_PANGKAT,
    settings: INITIAL_SETTINGS,
    notifications: INITIAL_NOTIFICATIONS,
    activeUserId: defaultUsers[0].id,
    tahunAnggaran: INITIAL_SETTINGS.defaultTahunAnggaran,
    userProfiles: defaultUsers,
    rolePermissions: { ...DEFAULT_ROLE_PERMISSIONS },
    auditLogs: INITIAL_AUDIT_LOGS,
    docTemplates: DOC_TEMPLATES.map((t) => ({ ...t })),
  };
}

export const ApipProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [activeRoute, setActiveRouteState] = useState<NavRoute>('dashboard');
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(null);
  const [generatorInitialTab, setGeneratorInitialTab] = useState<'usulan' | 'km24'>('usulan');
  const [masterDokumenInitialTab, setMasterDokumenInitialTab] = useState<'km' | 'usulan'>('km');
  const [toast, setToast] = useState<{
    message: string;
    variant: 'success' | 'danger' | 'info';
  } | null>(null);

  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveConnected, setDriveConnected] = useState(false);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [driveError, setDriveError] = useState<string | null>(null);

  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [theme, setThemeState] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'light';
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SESSION_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const setTheme = useCallback((next: 'light' | 'dark') => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);
  const [cloudAuthReady, setCloudAuthReady] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [cloudLastSyncedAt, setCloudLastSyncedAt] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;

  const cloudMetaRef = useRef<{
    uid: string | null;
    existsWorkspace: boolean;
    existingSections: Set<SectionId>;
    existingOpdChunkIndices: Set<number>;
    existingAssetChunkIds: Set<string>;
    opdChunkCount: number;
    sectionHashes: Map<SectionId, string>;
    opdChunkHashes: Map<number, string>;
    assetHashes: Map<string, string>;
    assetChunkCounts: Map<string, number>;
    metaHash: string;
    hydrated: boolean;
    applyingRemote: boolean;
  }>({
    uid: null,
    existsWorkspace: false,
    existingSections: new Set<SectionId>(),
    existingOpdChunkIndices: new Set<number>(),
    existingAssetChunkIds: new Set<string>(),
    opdChunkCount: 0,
    sectionHashes: new Map<SectionId, string>(),
    opdChunkHashes: new Map<number, string>(),
    assetHashes: new Map<string, string>(),
    assetChunkCounts: new Map<string, number>(),
    metaHash: '',
    hydrated: false,
    applyingRemote: false,
  });
  const pushLockRef = useRef<Promise<boolean>>(Promise.resolve(true));

  useEffect(() => {
    try {
      const storageState = {
        ...state,
        kmRequirements: state.kmRequirements.map((req) => {
          if (!req.sampleTemplateDataUrl) return req;
          const rest = { ...req };
          delete rest.sampleTemplateDataUrl;
          return rest;
        }),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(storageState));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    const unsubDrive = initAuth(
      (signedInUser) => {
        setDriveUser(signedInUser);
        setDriveConnected(true);
      },
      () => {
        setDriveUser(null);
        setDriveConnected(false);
        setDriveFiles([]);
      }
    );
    const unsubUser = initAuthUser((user) => {
      setCloudUser(user);
      setCloudAuthReady(true);
      if (!user) {
        setCloudSynced(false);
        setCloudError(null);
        cloudMetaRef.current = {
          uid: null,
          existsWorkspace: false,
          existingSections: new Set<SectionId>(),
          existingOpdChunkIndices: new Set<number>(),
          existingAssetChunkIds: new Set<string>(),
          opdChunkCount: 0,
          sectionHashes: new Map<SectionId, string>(),
          opdChunkHashes: new Map<number, string>(),
          assetHashes: new Map<string, string>(),
          assetChunkCounts: new Map<string, number>(),
          metaHash: '',
          hydrated: false,
          applyingRemote: false,
        };
      }
    });
    return () => {
      unsubDrive();
      unsubUser();
    };
  }, []);

  const showToast = useCallback(
    (message: string, variant: 'success' | 'danger' | 'info' = 'success') => {
      setToast({ message, variant });
    },
    []
  );

  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const activeUser = useMemo(
    () =>
      state.userProfiles.find((u) => u.id === state.activeUserId) ||
      state.userProfiles[0] ||
      USER_PROFILES[0],
    [state.activeUserId, state.userProfiles]
  );

  const hasPermission = useCallback(
    (perm: PermissionKey): boolean => {
      const perms = state.rolePermissions[activeUser.role] || [];
      return checkPermission(perm, activeUser.role, perms);
    },
    [activeUser.role, state.rolePermissions]
  );

  const canAccessRoute = useCallback(
    (route: NavRoute): boolean => {
      const perms = state.rolePermissions[activeUser.role] || [];
      return checkRouteAccess(route, activeUser.role, perms);
    },
    [activeUser.role, state.rolePermissions]
  );

  const setActiveRoute = useCallback(
    (route: NavRoute) => {
      if (!canAccessRoute(route)) {
        if (isAdminOnlyRoute(route)) {
          showToast(
            'Halaman Master Data dan Pengaturan hanya dapat diakses oleh akun Admin.',
            'danger'
          );
        } else {
          showToast(
            'Akses menu ini dibatasi sesuai Role & Hak Akses yang diatur Admin.',
            'danger'
          );
        }
        return;
      }
      setActiveRouteState(route);
    },
    [canAccessRoute, showToast]
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    if (!canAccessRoute(activeRoute)) {
      setActiveRouteState('dashboard');
    }
  }, [activeRoute, canAccessRoute, isAuthenticated]);

  const appendAuditEntry = useCallback(
    (
      prev: PersistedState,
      entry: {
        category: SystemAuditCategory;
        action: string;
        detail: string;
        targetRef?: string;
        irban?: IrbanCode;
      },
      actorOverride?: UserProfile
    ): SystemAuditLog[] => {
      const actor =
        actorOverride ||
        prev.userProfiles.find((u) => u.id === prev.activeUserId) ||
        prev.userProfiles[0] ||
        USER_PROFILES[0];
      const item: SystemAuditLog = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        actorIrban: actor.irban,
        category: entry.category,
        action: entry.action,
        targetRef: entry.targetRef,
        detail: entry.detail,
        irban: entry.irban,
      };
      return [item, ...prev.auditLogs].slice(0, MAX_AUDIT_LOGS);
    },
    []
  );

  const addAuditLog = useCallback(
    (entry: {
      category: SystemAuditCategory;
      action: string;
      detail: string;
      targetRef?: string;
      irban?: IrbanCode;
    }) => {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAuditEntry(prev, entry),
      }));
    },
    [appendAuditEntry]
  );

  const unreadCount = useMemo(
    () => state.notifications.filter((n) => !n.read).length,
    [state.notifications]
  );

  const setTahunAnggaran = useCallback((year: number) => {
    setState((prev) => ({ ...prev, tahunAnggaran: year }));
  }, []);

  const switchUser = useCallback(
    (userId: string) => {
      const target = state.userProfiles.find((u) => u.id === userId);
      if (!target) return;
      setState((prev) => ({
        ...prev,
        activeUserId: userId,
        auditLogs: appendAuditEntry(
          prev,
          {
            category: 'Role & Akses',
            action: 'Beralih Pengguna Aktif',
            targetRef: target.name,
            detail: `Sesi aktif beralih ke ${target.name} (${target.roleLabel}).`,
            irban: target.irban,
          },
          target
        ),
      }));
      const nextPerms = state.rolePermissions[target.role] || [];
      if (!checkRouteAccess(activeRoute, target.role, nextPerms)) {
        setActiveRouteState('dashboard');
      }
      showToast(`Beralih peran aktif ke ${target.name} (${target.roleLabel}).`, 'info');
    },
    [activeRoute, appendAuditEntry, showToast, state.rolePermissions, state.userProfiles]
  );

  const loginAsUser = useCallback(
    (userId: string) => {
      const target =
        state.userProfiles.find((u) => u.id === userId) || state.userProfiles[0];
      if (!target) return;
      try {
        localStorage.setItem(SESSION_STORAGE_KEY, '1');
      } catch {
        // Ignore storage errors
      }
      setState((prev) => ({
        ...prev,
        activeUserId: target.id,
        auditLogs: appendAuditEntry(
          prev,
          {
            category: 'Role & Akses',
            action: 'Masuk ke Aplikasi',
            targetRef: target.name,
            detail: `Masuk sebagai ${target.name} (${target.roleLabel}).`,
            irban: target.irban,
          },
          target
        ),
      }));
      setIsAuthenticated(true);
      setActiveRouteState('dashboard');
      showToast(`Selamat datang, ${target.name} (${target.roleLabel}).`, 'success');
    },
    [appendAuditEntry, showToast, state.userProfiles]
  );

  const logoutToLanding = useCallback(() => {
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setIsAuthenticated(false);
    showToast('Anda telah keluar ke halaman login.', 'info');
  }, [showToast]);

  const updateRolePermissions = useCallback(
    (role: UserRole, permissions: PermissionKey[]) => {
      const clean = Array.from(new Set(permissions));
      setState((prev) => {
        const sanitized = sanitizeRolePermissions({
          ...prev.rolePermissions,
          [role]: clean,
        });
        const appliedCount = sanitized[role].length;
        return {
          ...prev,
          rolePermissions: sanitized,
          auditLogs: appendAuditEntry(prev, {
            category: 'Role & Akses',
            action: 'Memperbarui Hak Akses Role',
            targetRef: role,
            detail: `Hak akses role ${role} diperbarui (${appliedCount} izin aktif).`,
          }),
        };
      });
      showToast(`Hak akses untuk role ${role} berhasil diperbarui.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const resetRolePermissions = useCallback(() => {
    setState((prev) => ({
      ...prev,
      rolePermissions: { ...DEFAULT_ROLE_PERMISSIONS },
      auditLogs: appendAuditEntry(prev, {
        category: 'Role & Akses',
        action: 'Reset Hak Akses Default',
        detail: 'Seluruh matriks hak akses role dikembalikan ke pengaturan standar.',
      }),
    }));
    showToast('Matriks hak akses dikembalikan ke default.', 'info');
  }, [appendAuditEntry, showToast]);

  const updateDocTemplate = useCallback(
    (index: number, partial: Partial<Omit<DocumentTemplateConfig, 'index' | 'group'>>) => {
      setState((prev) => {
        const nextTemplates = prev.docTemplates.map((tpl) => {
          if (tpl.index !== index) return tpl;
          return {
            ...tpl,
            ...partial,
            index: tpl.index,
            group: tpl.group,
            updatedAt: formatNowTimestampId(),
          };
        });
        const target = nextTemplates.find((t) => t.index === index);
        return {
          ...prev,
          docTemplates: nextTemplates,
          auditLogs: appendAuditEntry(prev, {
            category: 'Pengaturan',
            action: 'Memperbarui Template Dokumen',
            targetRef: target ? `${target.index}. ${target.name}` : `Template #${index}`,
            detail: target
              ? `Template ${target.name} (${target.templateVersion}) diperbarui — status ${
                  target.enabled ? 'Aktif' : 'Nonaktif'
                }.`
              : 'Template dokumen diperbarui.',
          }),
        };
      });
      showToast('Template dokumen berhasil disimpan dan tersinkron ke Generator.', 'success');
    },
    [appendAuditEntry, showToast]
  );

  const resetDocTemplates = useCallback(() => {
    setState((prev) => ({
      ...prev,
      docTemplates: DOC_TEMPLATES.map((t) => ({ ...t })),
      auditLogs: appendAuditEntry(prev, {
        category: 'Pengaturan',
        action: 'Reset Template Dokumen',
        detail: `Seluruh ${DOC_TEMPLATES.length} template dokumen dikembalikan ke konfigurasi standar.`,
      }),
    }));
    showToast('Seluruh template dokumen dikembalikan ke default.', 'info');
  }, [appendAuditEntry, showToast]);

  const addUserProfile = useCallback(
    (profile: Omit<UserProfile, 'id' | 'initials' | 'roleLabel' | 'avatarColor'>) => {
      const irbanless = profile.role === 'Admin' || profile.role === 'Inspektur';
      const cleanNip = profile.nip.trim();
      const rawPwd = profile.password?.trim();
      const newProfile: UserProfile = {
        id: `usr-${Date.now()}`,
        name: profile.name.trim(),
        nip: cleanNip,
        ...(rawPwd && rawPwd !== cleanNip ? { password: rawPwd } : {}),
        role: profile.role,
        irban: irbanless ? undefined : profile.irban,
        initials: makeInitials(profile.name),
        roleLabel: buildRoleLabel(
          profile.role,
          irbanless ? undefined : profile.irban
        ),
        avatarColor: ROLE_AVATAR_COLOR[profile.role],
      };
      setState((prev) => ({
        ...prev,
        userProfiles: [...prev.userProfiles, newProfile],
        auditLogs: appendAuditEntry(prev, {
          category: 'Role & Akses',
          action: 'Menambah Pengguna',
          targetRef: newProfile.name,
          detail: `Pengguna baru ditambahkan dengan role ${newProfile.roleLabel}.`,
          irban: newProfile.irban,
        }),
      }));
      showToast(`Pengguna ${newProfile.name} berhasil ditambahkan.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const updateUserProfile = useCallback(
    (
      id: string,
      partial: Partial<Pick<UserProfile, 'name' | 'nip' | 'role' | 'irban' | 'password'>>
    ) => {
      const targetBefore = state.userProfiles.find((u) => u.id === id);
      if (
        targetBefore?.role === 'Admin' &&
        partial.role &&
        partial.role !== 'Admin' &&
        state.userProfiles.filter((u) => u.role === 'Admin').length <= 1
      ) {
        showToast('Minimal harus ada satu akun dengan role Admin.', 'danger');
        return;
      }
      setState((prev) => {
        const passwordChanged = partial.password !== undefined;
        const nextProfiles = prev.userProfiles.map((u) => {
          if (u.id !== id) return u;
          const nextName = partial.name !== undefined ? partial.name.trim() : u.name;
          const nextNip = partial.nip !== undefined ? partial.nip.trim() : u.nip;
          const nextRole = partial.role ?? u.role;
          const nextIrban =
            nextRole === 'Admin' || nextRole === 'Inspektur'
              ? undefined
              : partial.irban !== undefined
              ? partial.irban
              : u.irban;
          const nextPassword =
            partial.password === undefined
              ? u.password
              : (() => {
                  const trimmed = partial.password.trim();
                  return trimmed && trimmed !== nextNip ? trimmed : undefined;
                })();
          return {
            ...u,
            name: nextName,
            nip: nextNip,
            password: nextPassword,
            role: nextRole,
            irban: nextIrban,
            initials: makeInitials(nextName),
            roleLabel: buildRoleLabel(nextRole, nextIrban),
            avatarColor: ROLE_AVATAR_COLOR[nextRole],
          };
        });
        const target = nextProfiles.find((u) => u.id === id);
        return {
          ...prev,
          userProfiles: nextProfiles,
          auditLogs: appendAuditEntry(prev, {
            category: 'Role & Akses',
            action: passwordChanged ? 'Memperbarui Profil & Password' : 'Mengubah Role Pengguna',
            targetRef: target?.name || id,
            detail: target
              ? `Profil diperbarui menjadi ${target.name} (${target.roleLabel})${
                  passwordChanged ? ' termasuk pembaruan password.' : '.'
                }`
              : 'Data pengguna diperbarui.',
            irban: target?.irban,
          }),
        };
      });
      showToast('Data dan role pengguna berhasil diperbarui.', 'success');
    },
    [appendAuditEntry, showToast, state.userProfiles]
  );

  const resetUserPassword = useCallback(
    (id: string) => {
      const target = state.userProfiles.find((u) => u.id === id);
      if (!target) return;
      setState((prev) => ({
        ...prev,
        userProfiles: prev.userProfiles.map((u) =>
          u.id === id ? { ...u, password: undefined } : u
        ),
        auditLogs: appendAuditEntry(prev, {
          category: 'Role & Akses',
          action: 'Reset Password ke NIP',
          targetRef: target.name,
          detail: `Password akun ${target.name} dikembalikan ke password default (NIP).`,
          irban: target.irban,
        }),
      }));
      showToast(`Password ${target.name} dikembalikan ke default (NIP).`, 'success');
    },
    [appendAuditEntry, showToast, state.userProfiles]
  );

  const deleteUserProfile = useCallback(
    (id: string) => {
      if (state.userProfiles.length <= 1) {
        showToast('Minimal harus ada satu pengguna aktif di sistem.', 'danger');
        return;
      }
      if (id === state.activeUserId) {
        showToast('Tidak dapat menghapus pengguna yang sedang login.', 'danger');
        return;
      }
      const target = state.userProfiles.find((u) => u.id === id);
      if (
        target?.role === 'Admin' &&
        state.userProfiles.filter((u) => u.role === 'Admin').length <= 1
      ) {
        showToast('Tidak dapat menghapus satu-satunya akun Admin.', 'danger');
        return;
      }
      setState((prev) => ({
        ...prev,
        userProfiles: prev.userProfiles.filter((u) => u.id !== id),
        auditLogs: appendAuditEntry(prev, {
          category: 'Role & Akses',
          action: 'Menghapus Pengguna',
          targetRef: target?.name || id,
          detail: `Akun ${target?.name || id} (${target?.roleLabel || '-'}) dihapus dari daftar pengguna.`,
          irban: target?.irban,
        }),
      }));
      showToast('Pengguna berhasil dihapus.', 'info');
    },
    [appendAuditEntry, showToast, state.activeUserId, state.userProfiles]
  );

  const syncUsersWithPegawai = useCallback(() => {
    const result = syncUserProfilesFromPegawai(state.userProfiles, state.masterPegawai, {
      activeUserId: state.activeUserId,
      fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
    });
    const totalChanges = result.added + result.updated + result.removed;
    if (totalChanges > 0) {
      setState((prev) => {
        const nextActiveId = result.next.some((u) => u.id === prev.activeUserId)
          ? prev.activeUserId
          : result.next[0]?.id || prev.activeUserId;
        return {
          ...prev,
          userProfiles: result.next,
          activeUserId: nextActiveId,
          auditLogs: appendAuditEntry(prev, {
            category: 'Role & Akses',
            action: 'Sinkronisasi Pengguna dari Pegawai APIP',
            detail: `Sinkronisasi selesai: ${result.added} ditambahkan, ${result.updated} diperbarui, ${result.removed} dibersihkan.`,
          }),
        };
      });
      showToast(
        `Daftar pengguna disinkronkan dari Data Pegawai APIP (${result.added} baru, ${result.updated} diperbarui).`,
        'success'
      );
    } else {
      showToast('Daftar pengguna sudah sesuai dengan Data Pegawai APIP.', 'info');
    }
    return { added: result.added, updated: result.updated, removed: result.removed };
  }, [appendAuditEntry, showToast, state.activeUserId, state.masterPegawai, state.userProfiles]);

  const markNotificationRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const pushNotification = useCallback(
    (title: string, description: string, route: NavRoute, assignmentId?: string) => {
      const item: NotificationItem = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        description,
        timestamp: 'Baru saja',
        read: false,
        route,
        assignmentId,
      };
      setState((prev) => ({
        ...prev,
        notifications: [item, ...prev.notifications].slice(0, 15),
      }));
    },
    []
  );

  const getNextNomorRegister = useCallback(() => {
    const year = state.tahunAnggaran;
    let maxSeq = 149;
    state.assignments.forEach((a) => {
      const m = a.nomorRegister.match(/PA-\d{4}-(\d+)/);
      if (m) {
        const num = parseInt(m[1], 10);
        if (num > maxSeq) maxSeq = num;
      }
    });
    return `PA-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
  }, [state.assignments, state.tahunAnggaran]);

  const bumpVersion = (current?: string) => {
    if (!current) return 'v1.0';
    const match = current.match(/^v(\d+)\.(\d+)$/);
    if (!match) return 'v1.1';
    return `v${match[1]}.${parseInt(match[2], 10) + 1}`;
  };

  const createOrUpdateAssignment = useCallback(
    (
      data: Omit<AssignmentRecord, 'id' | 'logs' | 'progressPercent' | 'version'> & {
        id?: string;
        version?: string;
      },
      submitDirectly: boolean
    ): AssignmentRecord => {
      const now = formatNowTimestampId();
      const targetStatus: AssignmentStatus = submitDirectly ? 'Diajukan' : 'Draft';
      const newLog = {
        id: `log-${Date.now()}`,
        timestamp: now,
        actor: activeUser.name,
        role: activeUser.roleLabel,
        action: submitDirectly ? 'Mengajukan Usulan' : 'Menyimpan Draft',
        note: submitDirectly
          ? 'Usulan diajukan ke Operator untuk verifikasi administrasi.'
          : 'Draft usulan disimpan untuk penyempurnaan.',
        statusTo: targetStatus,
      };

      const targetId = data.id || `asg-${Date.now()}`;
      const resultRecord: AssignmentRecord = {
        ...data,
        id: targetId,
        status: targetStatus,
        version: data.id
          ? submitDirectly
            ? bumpVersion(data.version)
            : data.version || 'v0.9'
          : submitDirectly
          ? 'v1.0'
          : 'v0.9',
        progressPercent: submitDirectly ? 25 : 10,
        catatanTerakhir: newLog.note,
        logs: [newLog],
      };

      setState((prev) => {
        const existingIdx = data.id
          ? prev.assignments.findIndex((a) => a.id === data.id)
          : -1;

        if (existingIdx >= 0) {
          const existing = prev.assignments[existingIdx];
          const updated: AssignmentRecord = {
            ...existing,
            ...data,
            id: existing.id,
            status: targetStatus,
            version: submitDirectly ? bumpVersion(existing.version) : existing.version,
            progressPercent: submitDirectly ? 25 : 10,
            catatanTerakhir: newLog.note,
            logs: [...existing.logs, newLog],
          };
          const copy = [...prev.assignments];
          copy[existingIdx] = updated;
          return {
            ...prev,
            assignments: copy,
            auditLogs: appendAuditEntry(prev, {
              category: 'Usulan',
              action: submitDirectly ? 'Revisi & Pengajuan Usulan' : 'Memperbarui Draft Usulan',
              targetRef: data.nomorRegister,
              detail: `${data.namaPenugasan} (${data.opdTargets.map((o) => o.opdName).join(', ')}) — versi ${updated.version}.`,
              irban: data.irban,
            }),
          };
        }

        return {
          ...prev,
          assignments: [resultRecord, ...prev.assignments],
          auditLogs: appendAuditEntry(prev, {
            category: 'Usulan',
            action: submitDirectly ? 'Membuat & Mengajukan Usulan' : 'Menyimpan Draft Usulan',
            targetRef: data.nomorRegister,
            detail: `${data.namaPenugasan} (${data.opdTargets.map((o) => o.opdName).join(', ')}).`,
            irban: data.irban,
          }),
        };
      });

      if (submitDirectly) {
        pushNotification(
          'Usulan Baru Diajukan',
          `${data.nomorRegister} — ${data.namaPenugasan} siap diverifikasi.`,
          'verifikasi',
          targetId
        );
      }
      setEditingAssignmentId(null);
      return resultRecord;
    },
    [activeUser, appendAuditEntry, pushNotification]
  );

  const deleteDraft = useCallback(
    (id: string) => {
      setState((prev) => {
        const target = prev.assignments.find((a) => a.id === id);
        return {
          ...prev,
          assignments: prev.assignments.filter((a) => a.id !== id),
          auditLogs: appendAuditEntry(prev, {
            category: 'Usulan',
            action: 'Menghapus Draft Usulan',
            targetRef: target?.nomorRegister || id,
            detail: target
              ? `Draft "${target.namaPenugasan}" dihapus dari daftar usulan.`
              : 'Draft usulan dihapus.',
            irban: target?.irban,
          }),
        };
      });
      showToast('Draft usulan berhasil dihapus.', 'info');
    },
    [appendAuditEntry, showToast]
  );

  const verifyAssignment = useCallback(
    (
      id: string,
      decision: 'approve' | 'return',
      checklist: VerificationChecklist,
      note: string
    ) => {
      const targetStatus: AssignmentStatus =
        decision === 'approve' ? 'Menunggu Persetujuan Irban' : 'Dikembalikan';
      const now = formatNowTimestampId();

      let nomorRegister = '';
      setState((prev) => {
        let irbanRef: IrbanCode | undefined;
        let titleRef = '';
        const nextAssignments = prev.assignments.map((a) => {
          if (a.id !== id) return a;
          nomorRegister = a.nomorRegister;
          irbanRef = a.irban;
          titleRef = a.namaPenugasan;
          return {
            ...a,
            status: targetStatus,
            version: bumpVersion(a.version),
            verificationChecklist: checklist,
            progressPercent: decision === 'approve' ? 48 : 15,
            catatanTerakhir:
              note.trim() ||
              (decision === 'approve'
                ? 'Lolos verifikasi administrasi.'
                : 'Dikembalikan untuk revisi kelengkapan.'),
            logs: [
              ...a.logs,
              {
                id: `log-${Date.now()}`,
                timestamp: now,
                actor: activeUser.name,
                role: activeUser.roleLabel,
                action:
                  decision === 'approve'
                    ? 'Lolos Verifikasi → Diteruskan ke Irban'
                    : 'Dikembalikan ke Pengusul',
                note:
                  note.trim() ||
                  (decision === 'approve'
                    ? 'Seluruh checklist kelengkapan administrasi terpenuhi.'
                    : 'Perlu perbaikan data usulan.'),
                statusTo: targetStatus,
              },
            ],
          };
        });
        return {
          ...prev,
          assignments: nextAssignments,
          auditLogs: appendAuditEntry(prev, {
            category: 'Verifikasi',
            action:
              decision === 'approve'
                ? 'Verifikasi Administrasi Disetujui'
                : 'Verifikasi Dikembalikan (Revisi)',
            targetRef: nomorRegister || id,
            detail: note.trim() || `${titleRef} — ${decision === 'approve' ? 'Diteruskan ke Irban.' : 'Perlu perbaikan kelengkapan.'}`,
            irban: irbanRef,
          }),
        };
      });

      if (nomorRegister) {
        pushNotification(
          decision === 'approve'
            ? 'Menunggu Persetujuan Irban'
            : 'Usulan Dikembalikan',
          `${nomorRegister} — ${
            decision === 'approve'
              ? 'Lolos verifikasi dan diteruskan ke Irban.'
              : note.trim() || 'Perlu revisi oleh pengusul.'
          }`,
          decision === 'approve' ? 'persetujuan-irban' : 'daftar',
          id
        );
      }
    },
    [activeUser, appendAuditEntry, pushNotification]
  );

  const approveIrban = useCallback(
    (id: string, decision: 'approve' | 'return', note: string) => {
      const targetStatus: AssignmentStatus =
        decision === 'approve' ? 'Menunggu Persetujuan' : 'Dikembalikan';
      const now = formatNowTimestampId();

      let nomorRegister = '';
      setState((prev) => {
        let irbanRef: IrbanCode | undefined;
        let titleRef = '';
        const nextAssignments = prev.assignments.map((a) => {
          if (a.id !== id) return a;
          nomorRegister = a.nomorRegister;
          irbanRef = a.irban;
          titleRef = a.namaPenugasan;
          return {
            ...a,
            status: targetStatus,
            version: bumpVersion(a.version),
            progressPercent: decision === 'approve' ? 65 : 20,
            catatanTerakhir:
              note.trim() ||
              (decision === 'approve'
                ? 'Disetujui Irban, menunggu persetujuan Inspektur Daerah.'
                : 'Dikembalikan oleh Irban untuk perbaikan substansi.'),
            logs: [
              ...a.logs,
              {
                id: `log-${Date.now()}`,
                timestamp: now,
                actor: activeUser.name,
                role: activeUser.roleLabel,
                action: decision === 'approve' ? 'Disetujui Irban' : 'Dikembalikan Irban',
                note:
                  note.trim() ||
                  (decision === 'approve'
                    ? 'Diteruskan ke Inspektur Daerah untuk persetujuan akhir.'
                    : 'Perlu revisi substansi penugasan.'),
                statusTo: targetStatus,
              },
            ],
          };
        });
        return {
          ...prev,
          assignments: nextAssignments,
          auditLogs: appendAuditEntry(prev, {
            category: 'Persetujuan',
            action:
              decision === 'approve'
                ? 'Persetujuan Irban Disetujui'
                : 'Persetujuan Irban Dikembalikan (Revisi)',
            targetRef: nomorRegister || id,
            detail: note.trim() || `${titleRef} — ${decision === 'approve' ? 'Diteruskan ke Inspektur.' : 'Perlu revisi substansi.'}`,
            irban: irbanRef,
          }),
        };
      });

      if (nomorRegister) {
        pushNotification(
          decision === 'approve'
            ? 'Menunggu Persetujuan Inspektur'
            : 'Usulan Dikembalikan Irban',
          `${nomorRegister} telah ditindaklanjuti oleh Irban.`,
          decision === 'approve' ? 'persetujuan-inspektur' : 'daftar',
          id
        );
      }
      showToast(
        decision === 'approve'
          ? `Usulan ${nomorRegister} disetujui Irban dan diteruskan ke Inspektur Daerah.`
          : `Usulan ${nomorRegister} dikembalikan ke Pengusul.`,
        decision === 'approve' ? 'success' : 'info'
      );
    },
    [activeUser, appendAuditEntry, pushNotification, showToast]
  );

  const approveInspektur = useCallback(
    (id: string, decision: 'approve' | 'return', note: string) => {
      const targetStatus: AssignmentStatus =
        decision === 'approve' ? 'Disetujui' : 'Dikembalikan';
      const now = formatNowTimestampId();

      let nomorRegister = '';
      setState((prev) => {
        let irbanRef: IrbanCode | undefined;
        let titleRef = '';
        const nextAssignments = prev.assignments.map((a) => {
          if (a.id !== id) return a;
          nomorRegister = a.nomorRegister;
          irbanRef = a.irban;
          titleRef = a.namaPenugasan;
          return {
            ...a,
            status: targetStatus,
            version: bumpVersion(a.version),
            progressPercent: decision === 'approve' ? 75 : 20,
            catatanTerakhir:
              note.trim() ||
              (decision === 'approve'
                ? 'Disetujui Inspektur Daerah, siap diterbitkan Nomor SP.'
                : 'Dikembalikan oleh Inspektur untuk penyesuaian.'),
            logs: [
              ...a.logs,
              {
                id: `log-${Date.now()}`,
                timestamp: now,
                actor: activeUser.name,
                role: activeUser.roleLabel,
                action: decision === 'approve' ? 'Disetujui Inspektur' : 'Dikembalikan Inspektur',
                note:
                  note.trim() ||
                  (decision === 'approve'
                    ? 'Lanjut ke administrasi penerbitan Nomor Surat Perintah.'
                    : 'Mohon sesuaikan jadwal atau susunan tim.'),
                statusTo: targetStatus,
              },
            ],
          };
        });
        return {
          ...prev,
          assignments: nextAssignments,
          auditLogs: appendAuditEntry(prev, {
            category: 'Persetujuan',
            action:
              decision === 'approve'
                ? 'Persetujuan Inspektur Disetujui'
                : 'Persetujuan Inspektur Dikembalikan (Revisi)',
            targetRef: nomorRegister || id,
            detail: note.trim() || `${titleRef} — ${decision === 'approve' ? 'Siap diterbitkan Nomor SP.' : 'Perlu penyesuaian.'}`,
            irban: irbanRef,
          }),
        };
      });

      if (nomorRegister) {
        pushNotification(
          decision === 'approve' ? 'Siap Terbit Nomor SP' : 'Usulan Dikembalikan Inspektur',
          `${nomorRegister} — ${
            decision === 'approve' ? 'Siap diterbitkan Nomor SP.' : 'Perlu perbaikan.'
          }`,
          decision === 'approve' ? 'nomor-sp' : 'daftar',
          id
        );
      }
      showToast(
        decision === 'approve'
          ? `Usulan ${nomorRegister} disetujui Inspektur Daerah dan siap diterbitkan Nomor SP.`
          : `Usulan ${nomorRegister} dikembalikan ke Pengusul.`,
        decision === 'approve' ? 'success' : 'info'
      );
    },
    [activeUser, appendAuditEntry, pushNotification, showToast]
  );

  const issueNomorSp = useCallback(
    (id: string, customNomorSp?: string, tanggalSp?: string): string => {
      const nextSeq = state.settings.nomorSpTerakhir + 1;
      const generatedSp =
        customNomorSp?.trim() ||
        formatSpNumber(
          state.settings.kodeKlasifikasiSp,
          nextSeq,
          state.settings.prefixNomorSp,
          state.tahunAnggaran
        );
      const tgl = tanggalSp || new Date().toISOString().slice(0, 10);
      const now = formatNowTimestampId();

      let nomorRegister = '';
      setState((prev) => {
        let irbanRef: IrbanCode | undefined;
        let titleRef = '';
        const nextAssignments = prev.assignments.map((a) => {
          if (a.id !== id) return a;
          nomorRegister = a.nomorRegister;
          irbanRef = a.irban;
          titleRef = a.namaPenugasan;
          return {
            ...a,
            status: 'Diterbitkan' as AssignmentStatus,
            nomorSp: generatedSp,
            tanggalSp: tgl,
            version: 'v2.0',
            progressPercent: 85,
            catatanTerakhir: `Nomor SP ${generatedSp} diterbitkan resmi.`,
            logs: [
              ...a.logs,
              {
                id: `log-${Date.now()}`,
                timestamp: now,
                actor: activeUser.name,
                role: activeUser.roleLabel,
                action: 'Penerbitan Nomor SP',
                note: `Nomor SP resmi diterbitkan: ${generatedSp}.`,
                statusTo: 'Diterbitkan' as AssignmentStatus,
              },
            ],
          };
        });
        return {
          ...prev,
          settings: {
            ...prev.settings,
            nomorSpTerakhir: customNomorSp?.trim()
              ? prev.settings.nomorSpTerakhir
              : prev.settings.nomorSpTerakhir + 1,
          },
          assignments: nextAssignments,
          auditLogs: appendAuditEntry(prev, {
            category: 'Nomor SP',
            action: 'Menerbitkan Nomor SP',
            targetRef: nomorRegister || id,
            detail: `Nomor SP resmi diterbitkan: ${generatedSp} (tgl. ${tgl}) untuk ${titleRef}.`,
            irban: irbanRef,
          }),
        };
      });

      pushNotification(
        'Nomor SP Diterbitkan',
        `${nomorRegister} resmi memperoleh SP ${generatedSp}. Siap generate dokumen.`,
        'generator',
        id
      );
      showToast(`Nomor SP ${generatedSp} berhasil diterbitkan untuk ${nomorRegister}.`, 'success');
      return generatedSp;
    },
    [activeUser, appendAuditEntry, pushNotification, showToast, state.settings, state.tahunAnggaran]
  );

  const updateMonitoringProgress = useCallback(
    (id: string, progress: number, markDone: boolean, note?: string) => {
      const clamped = Math.max(0, Math.min(100, progress));
      const now = formatNowTimestampId();
      setState((prev) => {
        let targetReg = id;
        let irbanRef: IrbanCode | undefined;
        let titleRef = '';
        const nextAssignments = prev.assignments.map((a) => {
          if (a.id !== id) return a;
          targetReg = a.nomorRegister;
          irbanRef = a.irban;
          titleRef = a.namaPenugasan;
          const nextStatus: AssignmentStatus = markDone || clamped === 100 ? 'Selesai' : a.status;
          return {
            ...a,
            progressPercent: markDone ? 100 : clamped,
            status: nextStatus,
            catatanTerakhir: note?.trim() || a.catatanTerakhir,
            logs: markDone
              ? [
                  ...a.logs,
                  {
                    id: `log-${Date.now()}`,
                    timestamp: now,
                    actor: activeUser.name,
                    role: activeUser.roleLabel,
                    action: 'Penugasan Selesai',
                    note: note?.trim() || 'Laporan hasil pengawasan selesai dan diarsipkan.',
                    statusTo: 'Selesai' as AssignmentStatus,
                  },
                ]
              : a.logs,
          };
        });
        return {
          ...prev,
          assignments: nextAssignments,
          auditLogs: markDone
            ? appendAuditEntry(prev, {
                category: 'Monitoring',
                action: 'Menandai Penugasan Selesai',
                targetRef: targetReg,
                detail: note?.trim() || `${titleRef} mencapai realisasi 100% dan ditandai selesai.`,
                irban: irbanRef,
              })
            : prev.auditLogs,
        };
      });
      showToast(
        markDone
          ? 'Penugasan ditandai selesai dan siap diarsipkan.'
          : `Progres pelaksanaan diperbarui menjadi ${clamped}%.`,
        'success'
      );
    },
    [activeUser, appendAuditEntry, showToast]
  );

  const buildKmTemplateConfig = useCallback((req: KmDocumentRequirement): DocumentTemplateConfig => {
    const stageText =
      req.stage === 'PERENCANAAN'
        ? 'Tahap Perencanaan Pengawasan'
        : req.stage === 'PELAKSANAAN'
        ? 'Tahap Pelaksanaan Pengawasan'
        : 'Tahap Pelaporan Pengawasan';
    const hasCustomDocx = isDocxDataUrl(req.sampleTemplateDataUrl, req.sampleTemplateFileName);
    const inspectionLabel =
      !req.inspectionType || req.inspectionType === 'ALL'
        ? 'Semua Jenis Pengawasan'
        : req.inspectionType;
    const versionTag = req.sampleTemplateFileName
      ? `TPL-KM-${req.code} (Custom)`
      : `TPL-KM-${req.code} v1.0`;

    return {
      index: 100 + (req.sortOrder || 1),
      name: `${req.code} — ${req.name}`,
      shortName: req.code,
      subtitle: `${stageText} · ${req.categoryName || 'Kendali Mutu'} · ${inspectionLabel}`,
      templateVersion: versionTag,
      group: 'cyan',
      enabled: true,
      headerTitle: `${req.code} — ${req.name.toUpperCase()}`,
      openingText:
        req.description ||
        `Dokumen standar Kendali Mutu (${req.code}) pada ${stageText} sesuai pedoman Inspektorat Daerah Kabupaten Sumedang.`,
      closingNote:
        'Dokumen ini disusun sebagai bagian dari Kendali Mutu Pengawasan Inspektorat Daerah Kabupaten Sumedang.',
      customFileName: hasCustomDocx ? req.sampleTemplateFileName : undefined,
      customFileDataUrl: hasCustomDocx ? req.sampleTemplateDataUrl : undefined,
      sectionsTemplate: [
        {
          key: 'km_ringkasan',
          label: `1. Identitas & Ketentuan Dokumen (${req.code})`,
          content: `Kategori: ${req.categoryName || stageText}\nJenis Pengawasan: ${inspectionLabel}\nSifat Dokumen: ${
            req.isMandatory ? 'Wajib (Mandatory)' : 'Opsional'
          }\nStatus Reviu: ${
            (req.requiresReview ?? true)
              ? 'Memerlukan Reviu Pengendali Teknis / Mutu'
              : 'Tanpa Reviu Berjenjang'
          }\nStatus Persetujuan: ${
            (req.requiresApproval ?? true) ? 'Memerlukan Persetujuan Pimpinan' : 'Otomatis'
          }\nKetentuan Berkas: ${(req.allowedExtensions || []).join(', ').toUpperCase() || 'DOCX/PDF'} (Maks. ${req.maxFileSizeMb} MB)`,
        },
        {
          key: 'km_uraian',
          label: '2. Uraian Substansi / Kertas Kerja Dokumen',
          content:
            req.description ||
            'Lengkapi uraian pelaksanaan, hasil pengujian/telaah, simpulan, serta referensi bukti dukung terkait pada penugasan ini.',
        },
        {
          key: 'km_catatan',
          label: '3. Catatan Pengendali Teknis & Pengendali Mutu',
          content:
            'Ruang catatan reviu berjenjang oleh Ketua Tim, Pengendali Teknis (Dalnis), dan Pengendali Mutu sebelum difinalkan pada Modul Kendali Mutu.',
        },
      ],
    };
  }, []);

  const generateDocument = useCallback(
    async (
      assignmentId: string,
      docTypeIndex: number,
      autoDownload = true,
      reviewModeOverride?: 'Satu Halaman per OPD' | 'Gabungan Seluruh OPD'
    ): Promise<GeneratedDocument | null> => {
      const assignment = state.assignments.find((a) => a.id === assignmentId);
      const template = state.docTemplates.find((t) => t.index === docTypeIndex);
      if (!assignment || !template) return null;

      const linkedPlan = state.ranwasItems.find((r) => r.convertedAssignmentId === assignmentId);
      const existingCount = state.documents.filter(
        (d) => d.assignmentId === assignmentId && d.docTypeIndex === docTypeIndex
      ).length;
      const versionNum = existingCount + 1;
      const safeSlug = template.shortName.replace(/\s+/g, '_');
      const fileName = `${safeSlug}_${assignment.nomorRegister}_v${versionNum}.docx`;
      const folderPath = `${state.settings.autoArchiveDrivePath}/${assignment.tahunAnggaran}/${assignment.nomorRegister}/`;
      const versionLabel = template.customFileName
        ? `${template.templateVersion} (Custom)`
        : template.templateVersion;

      let sizeLabel = '38 KB';
      let createdBlob: Blob | null = null;
      try {
        if (autoDownload) {
          createdBlob = await generateAndDownloadDocx(
            assignment,
            template.name,
            fileName,
            state.settings,
            template,
            {
              masterPegawai: state.masterPegawai,
              masterPenanggungJawab: state.masterPenanggungJawab,
              reviewMode: reviewModeOverride || assignment.modeReviewSheet,
              ranwasPlan: linkedPlan,
            }
          );
          sizeLabel = `${Math.max(12, Math.round(createdBlob.size / 1024))} KB`;
        }
      } catch {
        showToast('Gagal mengunduh file DOCX, namun metadata tersimpan.', 'danger');
      }

      if (createdBlob && driveConnected && state.settings.gdriveAutoUpload) {
        const token = await getAccessToken();
        if (token) {
          try {
            const folder = await findOrCreateFolder(
              token,
              state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG'
            );
            await uploadBlobToDrive(
              token,
              createdBlob,
              fileName,
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              folder.id
            );
            showToast(`${fileName} otomatis tersimpan ke Google Drive.`, 'success');
          } catch {
            showToast('Dokumen terunduh lokal, namun upload otomatis ke Drive gagal.', 'info');
          }
        }
      }

      const newDoc: GeneratedDocument = {
        id: `doc-${Date.now()}-${docTypeIndex}`,
        assignmentId,
        nomorRegister: assignment.nomorRegister,
        docTypeIndex,
        docTypeName: template.name,
        fileName,
        templateVersion: versionLabel,
        generatedAt: formatNowTimestampId(),
        version: `v${versionNum}.0`,
        folderPath,
        sizeLabel,
      };

      setState((prev) => ({
        ...prev,
        documents: [newDoc, ...prev.documents],
        auditLogs: appendAuditEntry(prev, {
          category: 'Dokumen',
          action: 'Membuat Dokumen DOCX',
          targetRef: assignment.nomorRegister,
          detail: `Dokumen ${template.name} (${fileName}) dibuat menggunakan template ${versionLabel}.`,
          irban: assignment.irban,
        }),
      }));

      return newDoc;
    },
    [
      appendAuditEntry,
      driveConnected,
      showToast,
      state.assignments,
      state.docTemplates,
      state.documents,
      state.masterPegawai,
      state.masterPenanggungJawab,
      state.ranwasItems,
      state.settings,
    ]
  );

  const generateAllDocuments = useCallback(
    async (
      assignmentId: string,
      reviewModeOverride?: 'Satu Halaman per OPD' | 'Gabungan Seluruh OPD'
    ): Promise<number> => {
      const assignment = state.assignments.find((a) => a.id === assignmentId);
      if (!assignment) return 0;

      const linkedPlan = state.ranwasItems.find((r) => r.convertedAssignmentId === assignmentId);
      const activeTemplates = state.docTemplates.filter((tpl) => tpl.enabled);
      const created: GeneratedDocument[] = [];
      const zipEntries: Array<{ name: string; blob: Blob }> = [];

      for (const tpl of activeTemplates) {
        const existingCount = state.documents.filter(
          (d) => d.assignmentId === assignmentId && d.docTypeIndex === tpl.index
        ).length;
        const versionNum = existingCount + 1;
        const safeSlug = tpl.shortName.replace(/\s+/g, '_');
        const fileName = `${safeSlug}_${assignment.nomorRegister}_v${versionNum}.docx`;
        const folderPath = `${state.settings.autoArchiveDrivePath}/${assignment.tahunAnggaran}/${assignment.nomorRegister}/`;
        const versionLabel = tpl.customFileName
          ? `${tpl.templateVersion} (Custom)`
          : tpl.templateVersion;

        let sizeLabel = `${32 + tpl.index * 2} KB`;
        try {
          const blob = await buildDocxBlob(assignment, tpl.name, state.settings, tpl, {
            masterPegawai: state.masterPegawai,
            masterPenanggungJawab: state.masterPenanggungJawab,
            reviewMode: reviewModeOverride || assignment.modeReviewSheet,
            ranwasPlan: linkedPlan,
          });
          sizeLabel = `${Math.max(12, Math.round(blob.size / 1024))} KB`;
          zipEntries.push({ name: fileName, blob });
        } catch {
          // Continue registering remaining docs if a single file fails
        }

        created.push({
          id: `doc-${Date.now()}-${tpl.index}-${Math.random().toString(36).slice(2, 5)}`,
          assignmentId,
          nomorRegister: assignment.nomorRegister,
          docTypeIndex: tpl.index,
          docTypeName: tpl.name,
          fileName,
          templateVersion: versionLabel,
          generatedAt: formatNowTimestampId(),
          version: `v${versionNum}.0`,
          folderPath,
          sizeLabel,
        });
      }

      if (zipEntries.length > 0) {
        try {
          const zipBlob = await bundleBlobsAsZip(zipEntries);
          triggerBlobDownload(zipBlob, `Paket_Dokumen_Usulan_${assignment.nomorRegister}.zip`);
        } catch {
          showToast('Gagal mengemas ZIP paket dokumen.', 'danger');
        }
      }

      setState((prev) => ({
        ...prev,
        documents: [...created.reverse(), ...prev.documents],
        auditLogs: appendAuditEntry(prev, {
          category: 'Dokumen',
          action: 'Generate Massal Dokumen Usulan',
          targetRef: assignment.nomorRegister,
          detail: `${created.length} dokumen DOCX berhasil digenerate sesuai template Master Dokumen.`,
          irban: assignment.irban,
        }),
      }));

      return created.length;
    },
    [
      appendAuditEntry,
      showToast,
      state.assignments,
      state.docTemplates,
      state.documents,
      state.masterPegawai,
      state.masterPenanggungJawab,
      state.ranwasItems,
      state.settings,
    ]
  );

  const generateKmDocx = useCallback(
    async (
      assignmentId: string,
      req: KmDocumentRequirement
    ): Promise<GeneratedDocument | null> => {
      const assignment = state.assignments.find((a) => a.id === assignmentId);
      if (!assignment) return null;

      const kmIndex = 100 + (req.sortOrder || 1);
      const docTypeName = `${req.code} — ${req.name}`;
      const existingCount = state.documents.filter(
        (d) =>
          d.assignmentId === assignmentId &&
          (d.docTypeName === docTypeName || d.docTypeIndex === kmIndex)
      ).length;
      const versionNum = existingCount + 1;
      const safeCode = req.code.replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `${safeCode}_${assignment.nomorRegister}_v${versionNum}.docx`;
      const folderPath = `${state.settings.autoArchiveDrivePath}/${assignment.tahunAnggaran}/${assignment.nomorRegister}/KM/`;
      const kmTemplate = buildKmTemplateConfig(req);

      let sizeLabel = '36 KB';
      let createdBlob: Blob | null = null;
      try {
        createdBlob = await generateAndDownloadDocx(
          assignment,
          docTypeName,
          fileName,
          state.settings,
          kmTemplate,
          {
            masterPegawai: state.masterPegawai,
            masterPenanggungJawab: state.masterPenanggungJawab,
            reviewMode: assignment.modeReviewSheet,
            kmRequirement: req,
          }
        );
        sizeLabel = `${Math.max(12, Math.round(createdBlob.size / 1024))} KB`;
      } catch {
        showToast('Gagal mengunduh file DOCX Kendali Mutu.', 'danger');
      }

      if (createdBlob && driveConnected && state.settings.gdriveAutoUpload) {
        const token = await getAccessToken();
        if (token) {
          try {
            const folder = await findOrCreateFolder(
              token,
              state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG'
            );
            await uploadBlobToDrive(
              token,
              createdBlob,
              fileName,
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              folder.id
            );
          } catch {
            // Best-effort Drive sync
          }
        }
      }

      const newDoc: GeneratedDocument = {
        id: `doc-km-${Date.now()}-${req.sortOrder}`,
        assignmentId,
        nomorRegister: assignment.nomorRegister,
        docTypeIndex: kmIndex,
        docTypeName,
        fileName,
        templateVersion: kmTemplate.templateVersion,
        generatedAt: formatNowTimestampId(),
        version: `v${versionNum}.0`,
        folderPath,
        sizeLabel,
      };

      setState((prev) => ({
        ...prev,
        documents: [newDoc, ...prev.documents],
        auditLogs: appendAuditEntry(prev, {
          category: 'Dokumen',
          action: 'Generate Dokumen KM (DOCX)',
          targetRef: assignment.nomorRegister,
          detail: `Dokumen Kendali Mutu ${docTypeName} (${fileName}) dibuat sesuai template ${kmTemplate.templateVersion}.`,
          irban: assignment.irban,
        }),
      }));

      return newDoc;
    },
    [
      appendAuditEntry,
      buildKmTemplateConfig,
      driveConnected,
      showToast,
      state.assignments,
      state.documents,
      state.masterPegawai,
      state.masterPenanggungJawab,
      state.settings,
    ]
  );

  const generateAllKmDocx = useCallback(
    async (assignmentId: string, reqs: KmDocumentRequirement[]): Promise<number> => {
      const assignment = state.assignments.find((a) => a.id === assignmentId);
      if (!assignment || reqs.length === 0) return 0;

      const sorted = [...reqs].sort((a, b) => a.sortOrder - b.sortOrder);
      const created: GeneratedDocument[] = [];
      const zipEntries: Array<{ name: string; blob: Blob }> = [];

      for (const req of sorted) {
        const kmIndex = 100 + (req.sortOrder || 1);
        const docTypeName = `${req.code} — ${req.name}`;
        const existingCount = state.documents.filter(
          (d) =>
            d.assignmentId === assignmentId &&
            (d.docTypeName === docTypeName || d.docTypeIndex === kmIndex)
        ).length;
        const versionNum = existingCount + 1;
        const safeCode = req.code.replace(/[^a-zA-Z0-9_-]/g, '_');
        const fileName = `${safeCode}_${assignment.nomorRegister}_v${versionNum}.docx`;
        const folderPath = `${state.settings.autoArchiveDrivePath}/${assignment.tahunAnggaran}/${assignment.nomorRegister}/KM/`;
        const kmTemplate = buildKmTemplateConfig(req);

        let sizeLabel = '36 KB';
        try {
          const blob = await buildDocxBlob(assignment, docTypeName, state.settings, kmTemplate, {
            masterPegawai: state.masterPegawai,
            masterPenanggungJawab: state.masterPenanggungJawab,
            reviewMode: assignment.modeReviewSheet,
            kmRequirement: req,
          });
          sizeLabel = `${Math.max(12, Math.round(blob.size / 1024))} KB`;
          zipEntries.push({ name: fileName, blob });
        } catch {
          // Continue registering remaining KM docs
        }

        created.push({
          id: `doc-km-${Date.now()}-${req.sortOrder}-${Math.random().toString(36).slice(2, 5)}`,
          assignmentId,
          nomorRegister: assignment.nomorRegister,
          docTypeIndex: kmIndex,
          docTypeName,
          fileName,
          templateVersion: kmTemplate.templateVersion,
          generatedAt: formatNowTimestampId(),
          version: `v${versionNum}.0`,
          folderPath,
          sizeLabel,
        });
      }

      if (zipEntries.length > 0) {
        try {
          const zipBlob = await bundleBlobsAsZip(zipEntries);
          triggerBlobDownload(
            zipBlob,
            `Paket_Kendali_Mutu_${sorted.length}_Dokumen_${assignment.nomorRegister}.zip`
          );
        } catch {
          showToast('Gagal mengemas ZIP paket dokumen Kendali Mutu.', 'danger');
        }
      }

      setState((prev) => ({
        ...prev,
        documents: [...created.reverse(), ...prev.documents],
        auditLogs: appendAuditEntry(prev, {
          category: 'Dokumen',
          action: 'Generate Massal Dokumen KM',
          targetRef: assignment.nomorRegister,
          detail: `${created.length} dokumen Kendali Mutu berhasil diregistrasi & dikemas dalam ZIP sesuai Master Dokumen.`,
          irban: assignment.irban,
        }),
      }));

      return created.length;
    },
    [
      appendAuditEntry,
      buildKmTemplateConfig,
      showToast,
      state.assignments,
      state.documents,
      state.masterPegawai,
      state.masterPenanggungJawab,
      state.settings,
    ]
  );

  const downloadDocument = useCallback(
    async (doc: GeneratedDocument) => {
      const assignment = state.assignments.find((a) => a.id === doc.assignmentId);
      if (!assignment) {
        showToast('Data penugasan sumber tidak ditemukan.', 'danger');
        return;
      }

      const linkedPlan = state.ranwasItems.find((r) => r.convertedAssignmentId === doc.assignmentId);
      let tpl = state.docTemplates.find((t) => t.index === doc.docTypeIndex);
      let kmReq: KmDocumentRequirement | undefined;

      if (!tpl && doc.docTypeIndex >= 100) {
        kmReq = state.kmRequirements.find(
          (r) =>
            `${r.code} — ${r.name}` === doc.docTypeName ||
            100 + (r.sortOrder || 1) === doc.docTypeIndex
        );
        if (kmReq) {
          tpl = buildKmTemplateConfig(kmReq);
        }
      }

      await generateAndDownloadDocx(assignment, doc.docTypeName, doc.fileName, state.settings, tpl, {
        masterPegawai: state.masterPegawai,
        masterPenanggungJawab: state.masterPenanggungJawab,
        reviewMode: assignment.modeReviewSheet,
        ranwasPlan: linkedPlan,
        kmRequirement: kmReq,
      });
      showToast(`Mengunduh ${doc.fileName}...`, 'success');
    },
    [
      buildKmTemplateConfig,
      showToast,
      state.assignments,
      state.docTemplates,
      state.kmRequirements,
      state.masterPegawai,
      state.masterPenanggungJawab,
      state.ranwasItems,
      state.settings,
    ]
  );

  const addMasterOpd = useCallback(
    (opd: Omit<MasterOpd, 'id'>) => {
      setState((prev) => ({
        ...prev,
        masterOpd: [{ ...opd, id: `opd-${Date.now()}` }, ...prev.masterOpd],
      }));
      showToast(`${opd.kategori} "${opd.nama}" berhasil ditambahkan.`, 'success');
    },
    [showToast]
  );

  const updateMasterOpd = useCallback(
    (id: string, opd: Omit<MasterOpd, 'id'>) => {
      setState((prev) => ({
        ...prev,
        masterOpd: prev.masterOpd.map((o) => (o.id === id ? { ...opd, id } : o)),
      }));
      showToast(`${opd.kategori} "${opd.nama}" berhasil diperbarui.`, 'success');
    },
    [showToast]
  );

  const importMasterOpd = useCallback(
    (
      items: Omit<MasterOpd, 'id'>[],
      mode: 'append' | 'replace',
      replaceCategory?: AuditiCategory
    ) => {
      let added = 0;
      let updated = 0;
      const baseStamp = Date.now();

      if (mode === 'replace') {
        const nextImported: MasterOpd[] = items.map((item, idx) => ({
          ...item,
          id: `opd-imp-${baseStamp}-${idx}`,
        }));
        added = nextImported.length;
        if (replaceCategory) {
          setState((prev) => ({
            ...prev,
            masterOpd: [
              ...nextImported,
              ...prev.masterOpd.filter((o) => o.kategori !== replaceCategory),
            ],
          }));
        } else {
          setState((prev) => ({ ...prev, masterOpd: nextImported }));
        }
      } else {
        const existingCopy = [...state.masterOpd];
        items.forEach((item, idx) => {
          const itemNpsn = (item.npsn || '').trim().toLowerCase();
          const itemKode = (item.kode || '').trim().toLowerCase();
          const itemNama = item.nama.trim().toLowerCase();
          const itemKec = (item.kecamatan || '').trim().toLowerCase();

          const matchIdx = existingCopy.findIndex((e) => {
            const eNpsn = (e.npsn || '').trim().toLowerCase();
            const eKode = (e.kode || '').trim().toLowerCase();

            // Jika kedua entitas memiliki NPSN, cocokkan hanya berdasarkan NPSN agar nama sama di desa/kecamatan berbeda tidak saling menimpa
            if (itemNpsn && eNpsn) {
              return eNpsn === itemNpsn;
            }
            if (itemNpsn && eKode === itemNpsn) {
              return true;
            }
            if (itemKode && eKode && eKode === itemKode) {
              return true;
            }
            if (itemNpsn && eNpsn !== itemNpsn) {
              return false;
            }
            const eKec = (e.kecamatan || '').trim().toLowerCase();
            const sameScope =
              e.kategori === item.kategori &&
              e.nama.trim().toLowerCase() === itemNama &&
              (!itemKec || !eKec || itemKec === eKec);
            return sameScope;
          });
          if (matchIdx >= 0) {
            existingCopy[matchIdx] = { ...existingCopy[matchIdx], ...item };
            updated += 1;
          } else {
            existingCopy.unshift({ ...item, id: `opd-imp-${baseStamp}-${idx}` });
            added += 1;
          }
        });
        setState((prev) => ({ ...prev, masterOpd: existingCopy }));
      }

      showToast(
        mode === 'replace'
          ? replaceCategory
            ? `Berhasil mengganti data ${replaceCategory} dengan ${added} entitas.`
            : `Berhasil mengganti data dengan ${added} entitas auditi.`
          : `Import selesai: ${added} data baru ditambahkan, ${updated} diperbarui.`,
        'success'
      );
      return { added, updated };
    },
    [showToast, state.masterOpd]
  );

  const restoreDefaultOpdCategories = useCallback(
    (categories: AuditiCategory[]) => {
      if (categories.length === 0) return 0;
      const result = mergeMissingSeedOpd(state.masterOpd, categories);
      if (result.restoredCount > 0) {
        setState((prev) => ({ ...prev, masterOpd: result.next }));
        showToast(
          `Berhasil memulihkan ${result.restoredCount} data bawaan (${result.restoredCategories.join(', ')}) tanpa menghapus data lainnya.`,
          'success'
        );
      } else {
        showToast(
          `Data bawaan untuk ${categories.join(', ')} sudah lengkap di daftar.`,
          'info'
        );
      }
      return result.restoredCount;
    },
    [showToast, state.masterOpd]
  );

  const syncMasterOpdPenanggungJawab = useCallback(() => {
    const result = applyOfficialPenanggungJawab(state.masterOpd);
    if (result.updatedCount > 0) {
      setState((prev) => ({
        ...prev,
        masterOpd: result.next,
      }));
      showToast(
        `Berhasil menyesuaikan Penanggung Jawab untuk ${result.updatedCount} entitas sesuai OPD, BUMD, dan lokasi Kecamatan.`,
        'success'
      );
    } else {
      showToast(
        'Seluruh entitas sudah sesuai dengan pemetaan Penanggung Jawab resmi.',
        'info'
      );
    }
    return result.updatedCount;
  }, [showToast, state.masterOpd]);

  const deleteMasterOpd = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        masterOpd: prev.masterOpd.filter((o) => o.id !== id),
      }));
      showToast('Data entitas berhasil dihapus.', 'info');
    },
    [showToast]
  );

  const addMasterPegawai = useCallback(
    (peg: Omit<MasterPegawai, 'id'>) => {
      setState((prev) => {
        const nextPegawai = [{ ...peg, id: `peg-${Date.now()}` }, ...prev.masterPegawai];
        return {
          ...prev,
          masterPegawai: nextPegawai,
          masterPenanggungJawab: syncPenanggungJawabFromPegawai(
            prev.masterPenanggungJawab,
            nextPegawai
          ).next,
          masterJabatan: syncJabatanFromPegawai(prev.masterJabatan, nextPegawai).next,
          masterPangkat: syncPangkatFromPegawai(prev.masterPangkat, nextPegawai).next,
          userProfiles: syncUserProfilesFromPegawai(prev.userProfiles, nextPegawai, {
            activeUserId: prev.activeUserId,
            fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
          }).next,
        };
      });
      showToast(`Pegawai "${peg.nama}" berhasil ditambahkan.`, 'success');
    },
    [showToast]
  );

  const updateMasterPegawai = useCallback(
    (id: string, peg: Omit<MasterPegawai, 'id'>) => {
      setState((prev) => {
        const nextPegawai = prev.masterPegawai.map((p) => (p.id === id ? { ...peg, id } : p));
        return {
          ...prev,
          masterPegawai: nextPegawai,
          masterPenanggungJawab: syncPenanggungJawabFromPegawai(
            prev.masterPenanggungJawab,
            nextPegawai
          ).next,
          masterJabatan: syncJabatanFromPegawai(prev.masterJabatan, nextPegawai).next,
          masterPangkat: syncPangkatFromPegawai(prev.masterPangkat, nextPegawai).next,
          userProfiles: syncUserProfilesFromPegawai(prev.userProfiles, nextPegawai, {
            activeUserId: prev.activeUserId,
            fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
          }).next,
        };
      });
      showToast(`Data pegawai "${peg.nama}" berhasil diperbarui.`, 'success');
    },
    [showToast]
  );

  const importMasterPegawai = useCallback(
    (items: Omit<MasterPegawai, 'id'>[], mode: 'append' | 'replace') => {
      let added = 0;
      let updated = 0;
      const baseStamp = Date.now();

      if (mode === 'replace') {
        const nextList: MasterPegawai[] = items.map((item, idx) => ({
          ...item,
          id: `peg-imp-${baseStamp}-${idx}`,
        }));
        added = nextList.length;
        setState((prev) => {
          const nextUsers = syncUserProfilesFromPegawai(prev.userProfiles, nextList, {
            activeUserId: prev.activeUserId,
            fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
          }).next;
          return {
            ...prev,
            masterPegawai: nextList,
            masterPenanggungJawab: syncPenanggungJawabFromPegawai(
              prev.masterPenanggungJawab,
              nextList
            ).next,
            masterJabatan: syncJabatanFromPegawai(prev.masterJabatan, nextList).next,
            masterPangkat: syncPangkatFromPegawai(prev.masterPangkat, nextList).next,
            userProfiles: nextUsers,
            activeUserId: nextUsers.some((u) => u.id === prev.activeUserId)
              ? prev.activeUserId
              : nextUsers[0]?.id || prev.activeUserId,
          };
        });
      } else {
        const existingCopy = [...state.masterPegawai];
        items.forEach((item, idx) => {
          const cleanNip = item.nip.replace(/\s+/g, '');
          const matchIdx = existingCopy.findIndex(
            (e) => e.nip.replace(/\s+/g, '') === cleanNip
          );
          if (matchIdx >= 0) {
            existingCopy[matchIdx] = { ...existingCopy[matchIdx], ...item };
            updated += 1;
          } else {
            existingCopy.unshift({ ...item, id: `peg-imp-${baseStamp}-${idx}` });
            added += 1;
          }
        });
        setState((prev) => ({
          ...prev,
          masterPegawai: existingCopy,
          masterPenanggungJawab: syncPenanggungJawabFromPegawai(
            prev.masterPenanggungJawab,
            existingCopy
          ).next,
          masterJabatan: syncJabatanFromPegawai(prev.masterJabatan, existingCopy).next,
          masterPangkat: syncPangkatFromPegawai(prev.masterPangkat, existingCopy).next,
          userProfiles: syncUserProfilesFromPegawai(prev.userProfiles, existingCopy, {
            activeUserId: prev.activeUserId,
            fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
          }).next,
        }));
      }

      showToast(
        mode === 'replace'
          ? `Berhasil mengganti data dengan ${added} pegawai APIP.`
          : `Import selesai: ${added} pegawai baru ditambahkan, ${updated} diperbarui.`,
        'success'
      );
      return { added, updated };
    },
    [showToast, state.masterPegawai]
  );

  const togglePegawaiAktif = useCallback((id: string) => {
    setState((prev) => {
      const nextPegawai = prev.masterPegawai.map((p) =>
        p.id === id ? { ...p, aktif: !p.aktif } : p
      );
      return {
        ...prev,
        masterPegawai: nextPegawai,
        masterPenanggungJawab: syncPenanggungJawabFromPegawai(
          prev.masterPenanggungJawab,
          nextPegawai
        ).next,
        userProfiles: syncUserProfilesFromPegawai(prev.userProfiles, nextPegawai, {
          activeUserId: prev.activeUserId,
          fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
        }).next,
      };
    });
  }, []);

  const deleteMasterPegawai = useCallback(
    (id: string) => {
      setState((prev) => {
        const nextPegawai = prev.masterPegawai.filter((p) => p.id !== id);
        const nextUsers = syncUserProfilesFromPegawai(prev.userProfiles, nextPegawai, {
          activeUserId: prev.activeUserId,
          fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
        }).next;
        return {
          ...prev,
          masterPegawai: nextPegawai,
          userProfiles: nextUsers,
          activeUserId: nextUsers.some((u) => u.id === prev.activeUserId)
            ? prev.activeUserId
            : nextUsers[0]?.id || prev.activeUserId,
        };
      });
      showToast('Data pegawai berhasil dihapus.', 'info');
    },
    [showToast]
  );

  const addMasterJenisPengawasan = useCallback(
    (item: Omit<MasterJenisPengawasan, 'id'>) => {
      setState((prev) => ({
        ...prev,
        masterJenisPengawasan: [
          { ...item, id: `jns-${Date.now()}` },
          ...prev.masterJenisPengawasan,
        ],
      }));
      showToast(`Jenis pengawasan "${item.nama}" berhasil ditambahkan.`, 'success');
    },
    [showToast]
  );

  const updateMasterJenisPengawasan = useCallback(
    (id: string, item: Omit<MasterJenisPengawasan, 'id'>) => {
      setState((prev) => ({
        ...prev,
        masterJenisPengawasan: prev.masterJenisPengawasan.map((j) =>
          j.id === id ? { ...item, id } : j
        ),
      }));
      showToast(`Jenis pengawasan "${item.nama}" berhasil diperbarui.`, 'success');
    },
    [showToast]
  );

  const importMasterJenisPengawasan = useCallback(
    (items: Omit<MasterJenisPengawasan, 'id'>[], mode: 'append' | 'replace') => {
      let added = 0;
      let updated = 0;
      const baseStamp = Date.now();

      if (mode === 'replace') {
        const nextList: MasterJenisPengawasan[] = items.map((item, idx) => ({
          ...item,
          id: `jns-imp-${baseStamp}-${idx}`,
        }));
        added = nextList.length;
        setState((prev) => ({ ...prev, masterJenisPengawasan: nextList }));
      } else {
        const existingCopy = [...state.masterJenisPengawasan];
        items.forEach((item, idx) => {
          const matchIdx = existingCopy.findIndex(
            (e) =>
              (item.kode && e.kode.toLowerCase() === item.kode.toLowerCase()) ||
              e.nama.toLowerCase() === item.nama.toLowerCase()
          );
          if (matchIdx >= 0) {
            existingCopy[matchIdx] = { ...existingCopy[matchIdx], ...item };
            updated += 1;
          } else {
            existingCopy.unshift({ ...item, id: `jns-imp-${baseStamp}-${idx}` });
            added += 1;
          }
        });
        setState((prev) => ({ ...prev, masterJenisPengawasan: existingCopy }));
      }

      showToast(
        mode === 'replace'
          ? `Berhasil mengganti data dengan ${added} jenis pengawasan.`
          : `Import selesai: ${added} jenis baru ditambahkan, ${updated} diperbarui.`,
        'success'
      );
      return { added, updated };
    },
    [showToast, state.masterJenisPengawasan]
  );

  const toggleJenisPengawasanAktif = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      masterJenisPengawasan: prev.masterJenisPengawasan.map((j) =>
        j.id === id ? { ...j, aktif: !j.aktif } : j
      ),
    }));
  }, []);

  const deleteMasterJenisPengawasan = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        masterJenisPengawasan: prev.masterJenisPengawasan.filter((j) => j.id !== id),
      }));
      showToast('Jenis pengawasan berhasil dihapus.', 'info');
    },
    [showToast]
  );

  const addMasterPenanggungJawab = useCallback(
    (pj: Omit<MasterPenanggungJawab, 'id'>) => {
      const item: MasterPenanggungJawab = {
        ...pj,
        id: `pj-${Date.now()}`,
      };
      setState((prev) => {
        const nextPj = normalizePenanggungJawabOrder([...prev.masterPenanggungJawab, item]);
        const saved = nextPj.find((x) => x.id === item.id) || item;
        return {
          ...prev,
          masterPenanggungJawab: nextPj,
          auditLogs: appendAuditEntry(prev, {
            category: 'Master Data',
            action: 'Menambah Penanggung Jawab',
            targetRef: saved.kode,
            detail: `Unit Penanggung Jawab ${saved.nama} (${saved.pejabatNama}) ditambahkan.`,
          }),
        };
      });
      showToast(`Penanggung Jawab "${item.nama}" berhasil ditambahkan.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const updateMasterPenanggungJawab = useCallback(
    (id: string, pj: Omit<MasterPenanggungJawab, 'id'>) => {
      setState((prev) => {
        const nextPj = normalizePenanggungJawabOrder(
          prev.masterPenanggungJawab.map((item) => (item.id === id ? { ...pj, id } : item))
        );
        const saved = nextPj.find((x) => x.id === id);
        return {
          ...prev,
          masterPenanggungJawab: nextPj,
          auditLogs: appendAuditEntry(prev, {
            category: 'Master Data',
            action: 'Memperbarui Penanggung Jawab',
            targetRef: saved?.kode || pj.kode,
            detail: `Data unit Penanggung Jawab ${pj.nama} (${pj.pejabatNama}) diperbarui.`,
          }),
        };
      });
      showToast(`Penanggung Jawab "${pj.nama}" berhasil diperbarui.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const togglePenanggungJawabAktif = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      masterPenanggungJawab: prev.masterPenanggungJawab.map((item) =>
        item.id === id ? { ...item, aktif: !item.aktif } : item
      ),
    }));
  }, []);

  const deleteMasterPenanggungJawab = useCallback(
    (id: string) => {
      const target = state.masterPenanggungJawab.find((item) => item.id === id);
      setState((prev) => ({
        ...prev,
        masterPenanggungJawab: normalizePenanggungJawabOrder(
          prev.masterPenanggungJawab.filter((item) => item.id !== id)
        ),
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Menghapus Penanggung Jawab',
          targetRef: target?.kode || id,
          detail: `Unit Penanggung Jawab ${target?.nama || id} dihapus dari Master Data.`,
        }),
      }));
      showToast('Data Penanggung Jawab berhasil dihapus.', 'info');
    },
    [appendAuditEntry, showToast, state.masterPenanggungJawab]
  );

  const syncPenanggungJawabPejabat = useCallback(() => {
    const result = syncPenanggungJawabFromPegawai(
      state.masterPenanggungJawab,
      state.masterPegawai
    );
    if (result.updatedCount > 0) {
      setState((prev) => ({
        ...prev,
        masterPenanggungJawab: result.next,
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Sinkronisasi Pejabat Penanggung Jawab',
          detail: `${result.updatedCount} dari ${result.matchedCount} unit Penanggung Jawab diperbarui dari Data Pegawai APIP berdasarkan Jabatan.`,
        }),
      }));
      showToast(
        `Berhasil menyesuaikan Pejabat & NIP untuk ${result.updatedCount} unit Penanggung Jawab dari Data Pegawai APIP.`,
        'success'
      );
    } else if (result.matchedCount > 0) {
      showToast(
        `Seluruh ${result.matchedCount} unit yang cocok sudah sesuai dengan Data Pegawai APIP.`,
        'info'
      );
    } else {
      showToast(
        'Belum ada Jabatan di Data Pegawai APIP yang cocok dengan unit Penanggung Jawab.',
        'info'
      );
    }
    return result.updatedCount;
  }, [appendAuditEntry, showToast, state.masterPegawai, state.masterPenanggungJawab]);

  const addMasterJabatan = useCallback(
    (jab: Omit<MasterJabatan, 'id'>) => {
      const item: MasterJabatan = { ...jab, id: `jab-${Date.now()}` };
      setState((prev) => ({
        ...prev,
        masterJabatan: [...prev.masterJabatan, item],
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Menambah Jabatan',
          targetRef: item.kode,
          detail: `Jabatan "${item.nama}" (${item.kelompok}) ditambahkan ke Master Data.`,
        }),
      }));
      showToast(`Jabatan "${item.nama}" berhasil ditambahkan.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const updateMasterJabatan = useCallback(
    (id: string, jab: Omit<MasterJabatan, 'id'>) => {
      setState((prev) => ({
        ...prev,
        masterJabatan: prev.masterJabatan.map((item) => (item.id === id ? { ...jab, id } : item)),
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Memperbarui Jabatan',
          targetRef: jab.kode,
          detail: `Data jabatan "${jab.nama}" (${jab.kelompok}) diperbarui.`,
        }),
      }));
      showToast(`Jabatan "${jab.nama}" berhasil diperbarui.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const toggleJabatanAktif = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      masterJabatan: prev.masterJabatan.map((item) =>
        item.id === id ? { ...item, aktif: !item.aktif } : item
      ),
    }));
  }, []);

  const deleteMasterJabatan = useCallback(
    (id: string) => {
      const target = state.masterJabatan.find((item) => item.id === id);
      setState((prev) => ({
        ...prev,
        masterJabatan: prev.masterJabatan.filter((item) => item.id !== id),
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Menghapus Jabatan',
          targetRef: target?.kode || id,
          detail: `Jabatan "${target?.nama || id}" dihapus dari Master Data.`,
        }),
      }));
      showToast('Data jabatan berhasil dihapus.', 'info');
    },
    [appendAuditEntry, showToast, state.masterJabatan]
  );

  const addMasterPangkat = useCallback(
    (pkt: Omit<MasterPangkat, 'id'>) => {
      const item: MasterPangkat = { ...pkt, id: `pkt-${Date.now()}` };
      setState((prev) => ({
        ...prev,
        masterPangkat: [...prev.masterPangkat, item],
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Menambah Pangkat',
          targetRef: item.kode,
          detail: `Pangkat "${item.pangkat} (${item.golongan})" ditambahkan ke Master Data.`,
        }),
      }));
      showToast(`Pangkat "${item.pangkat} (${item.golongan})" berhasil ditambahkan.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const updateMasterPangkat = useCallback(
    (id: string, pkt: Omit<MasterPangkat, 'id'>) => {
      setState((prev) => ({
        ...prev,
        masterPangkat: prev.masterPangkat.map((item) => (item.id === id ? { ...pkt, id } : item)),
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Memperbarui Pangkat',
          targetRef: pkt.kode,
          detail: `Data pangkat "${pkt.pangkat} (${pkt.golongan})" diperbarui.`,
        }),
      }));
      showToast(`Pangkat "${pkt.pangkat} (${pkt.golongan})" berhasil diperbarui.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const togglePangkatAktif = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      masterPangkat: prev.masterPangkat.map((item) =>
        item.id === id ? { ...item, aktif: !item.aktif } : item
      ),
    }));
  }, []);

  const deleteMasterPangkat = useCallback(
    (id: string) => {
      const target = state.masterPangkat.find((item) => item.id === id);
      setState((prev) => ({
        ...prev,
        masterPangkat: prev.masterPangkat.filter((item) => item.id !== id),
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Menghapus Pangkat',
          targetRef: target?.kode || id,
          detail: `Pangkat "${target ? `${target.pangkat} (${target.golongan})` : id}" dihapus dari Master Data.`,
        }),
      }));
      showToast('Data pangkat berhasil dihapus.', 'info');
    },
    [appendAuditEntry, showToast, state.masterPangkat]
  );

  const syncJabatanWithPegawai = useCallback(() => {
    const result = syncJabatanFromPegawai(state.masterJabatan, state.masterPegawai);
    if (result.addedCount > 0) {
      setState((prev) => ({
        ...prev,
        masterJabatan: result.next,
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Sinkronisasi Master Jabatan',
          detail: `${result.addedCount} data jabatan ditambahkan atau disesuaikan kelompoknya dari Data Pegawai APIP.`,
        }),
      }));
      showToast(
        `Berhasil menyinkronkan ${result.addedCount} data jabatan dari Data Pegawai APIP.`,
        'success'
      );
    } else {
      showToast('Seluruh nama dan kelompok jabatan dari Data Pegawai APIP sudah sesuai.', 'info');
    }
    return result.addedCount;
  }, [appendAuditEntry, showToast, state.masterJabatan, state.masterPegawai]);

  const syncPangkatWithPegawai = useCallback(() => {
    const result = syncPangkatFromPegawai(state.masterPangkat, state.masterPegawai);
    if (result.addedCount > 0) {
      setState((prev) => ({
        ...prev,
        masterPangkat: result.next,
        auditLogs: appendAuditEntry(prev, {
          category: 'Master Data',
          action: 'Sinkronisasi Master Pangkat',
          detail: `${result.addedCount} pangkat/golongan baru ditambahkan dari Data Pegawai APIP.`,
        }),
      }));
      showToast(
        `Berhasil menambahkan ${result.addedCount} pangkat/golongan baru dari Data Pegawai APIP.`,
        'success'
      );
    } else {
      showToast(
        'Seluruh pangkat & golongan di Data Pegawai APIP sudah ada di Master Pangkat.',
        'info'
      );
    }
    return result.addedCount;
  }, [appendAuditEntry, showToast, state.masterPangkat, state.masterPegawai]);

  const updateSettings = useCallback(
    (partial: Partial<AppSettings>) => {
      setState((prev) => {
        const nextSettings = normalizeSettings({ ...prev.settings, ...partial });
        const nextTahun =
          partial.defaultTahunAnggaran !== undefined
            ? nextSettings.defaultTahunAnggaran
            : prev.tahunAnggaran;
        return {
          ...prev,
          tahunAnggaran: nextTahun,
          settings: nextSettings,
          auditLogs: appendAuditEntry(prev, {
            category: 'Pengaturan',
            action: 'Memperbarui Pengaturan Sistem',
            detail: 'Identitas instansi, tahun anggaran, atau konfigurasi dokumen diperbarui.',
          }),
        };
      });
      showToast('Pengaturan sistem berhasil disimpan.', 'success');
    },
    [appendAuditEntry, showToast]
  );

  const addPkptItem = useCallback(
    (item: Omit<PkptProgram, 'id'>) => {
      const created: PkptProgram = {
        ...item,
        id: `pkpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setState((prev) => ({
        ...prev,
        pkptItems: [created, ...prev.pkptItems],
        auditLogs: appendAuditEntry(prev, {
          category: 'Pengaturan',
          action: 'Menambah Program PKPT',
          targetRef: created.kodeProgram,
          detail: `${created.judulProgram} (${created.pelaksanaIrban}, TA ${created.tahun}).`,
        }),
      }));
      showToast(`Program PKPT ${created.kodeProgram} berhasil ditambahkan.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const updatePkptItem = useCallback(
    (id: string, item: Omit<PkptProgram, 'id'>) => {
      setState((prev) => ({
        ...prev,
        pkptItems: prev.pkptItems.map((p) => (p.id === id ? { ...item, id } : p)),
        auditLogs: appendAuditEntry(prev, {
          category: 'Pengaturan',
          action: 'Memperbarui Program PKPT',
          targetRef: item.kodeProgram,
          detail: `${item.judulProgram} (${item.pelaksanaIrban}, TA ${item.tahun}) — status ${item.status}.`,
        }),
      }));
      showToast(`Program PKPT ${item.kodeProgram} berhasil diperbarui.`, 'success');
    },
    [appendAuditEntry, showToast]
  );

  const deletePkptItem = useCallback(
    (id: string) => {
      let deletedCode = id;
      setState((prev) => {
        const target = prev.pkptItems.find((p) => p.id === id);
        if (target) deletedCode = target.kodeProgram;
        return {
          ...prev,
          pkptItems: prev.pkptItems.filter((p) => p.id !== id),
          auditLogs: appendAuditEntry(prev, {
            category: 'Pengaturan',
            action: 'Menghapus Program PKPT',
            targetRef: deletedCode,
            detail: target
              ? `Menghapus program PKPT "${target.judulProgram}" (${target.kodeProgram}).`
              : 'Menghapus program PKPT.',
          }),
        };
      });
      showToast(`Program PKPT ${deletedCode} berhasil dihapus.`, 'info');
    },
    [appendAuditEntry, showToast]
  );

  const importPkptItems = useCallback(
    (
      items: Omit<PkptProgram, 'id'>[],
      mode: 'append' | 'replace'
    ): { added: number; updated: number } => {
      let added = 0;
      let updated = 0;
      setState((prev) => {
        if (mode === 'replace') {
          const nextList: PkptProgram[] = items.map((item, idx) => ({
            ...item,
            id: `pkpt-${Date.now()}-${idx}`,
          }));
          added = nextList.length;
          return {
            ...prev,
            pkptItems: nextList,
            auditLogs: appendAuditEntry(prev, {
              category: 'Pengaturan',
              action: 'Impor Massal PKPT (Ganti)',
              detail: `Mengganti daftar PKPT dengan ${nextList.length} program dari file CSV/Excel.`,
            }),
          };
        }

        const nextList = [...prev.pkptItems];
        items.forEach((item, idx) => {
          const key = item.kodeProgram.trim().toLowerCase();
          const existingIdx = nextList.findIndex(
            (p) => p.kodeProgram.trim().toLowerCase() === key && p.tahun === item.tahun
          );
          if (existingIdx >= 0) {
            nextList[existingIdx] = { ...item, id: nextList[existingIdx].id };
            updated += 1;
          } else {
            nextList.push({
              ...item,
              id: `pkpt-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            });
            added += 1;
          }
        });

        return {
          ...prev,
          pkptItems: nextList,
          auditLogs: appendAuditEntry(prev, {
            category: 'Pengaturan',
            action: 'Impor Massal PKPT (Gabung)',
            detail: `Impor PKPT selesai: ${added} ditambahkan, ${updated} diperbarui.`,
          }),
        };
      });
      showToast(`Impor PKPT berhasil: ${added} baru, ${updated} diperbarui.`, 'success');
      return { added, updated };
    },
    [appendAuditEntry, showToast]
  );

  const addRanwasItem = useCallback(
    (item: Omit<RanwasPlan, 'id'>): RanwasPlan => {
      const created: RanwasPlan = {
        ...item,
        id: `rw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        ranwasItems: [created, ...prev.ranwasItems],
        auditLogs: appendAuditEntry(prev, {
          category: 'Usulan',
          action: 'Registrasi Perencanaan (Ranwas)',
          targetRef: created.kodeRanwas,
          detail: `${created.judul} (${created.opdNama} · TA ${created.tahun}).`,
          irban: created.irban,
        }),
      }));
      showToast(`Rencana Pengawasan ${created.kodeRanwas} berhasil dibuat.`, 'success');
      return created;
    },
    [appendAuditEntry, showToast]
  );

  const updateRanwasItem = useCallback(
    (id: string, partial: Partial<Omit<RanwasPlan, 'id'>>) => {
      setState((prev) => {
        const target = prev.ranwasItems.find((r) => r.id === id);
        if (!target) return prev;
        const nextItem: RanwasPlan = {
          ...target,
          ...partial,
          id,
          updatedAt: new Date().toISOString(),
        };
        return {
          ...prev,
          ranwasItems: prev.ranwasItems.map((r) => (r.id === id ? nextItem : r)),
          auditLogs: appendAuditEntry(prev, {
            category: 'Usulan',
            action: 'Memperbarui Perencanaan (Ranwas)',
            targetRef: nextItem.kodeRanwas,
            detail: `${nextItem.judul} — Status ${nextItem.status}.`,
            irban: nextItem.irban,
          }),
        };
      });
    },
    [appendAuditEntry]
  );

  const deleteRanwasItem = useCallback(
    (id: string) => {
      let deletedCode = id;
      setState((prev) => {
        const target = prev.ranwasItems.find((r) => r.id === id);
        if (target) deletedCode = target.kodeRanwas;
        return {
          ...prev,
          ranwasItems: prev.ranwasItems.filter((r) => r.id !== id),
          auditLogs: appendAuditEntry(prev, {
            category: 'Usulan',
            action: 'Menghapus Perencanaan (Ranwas)',
            targetRef: deletedCode,
            detail: target
              ? `Menghapus rencana pengawasan "${target.judul}" (${target.kodeRanwas}).`
              : 'Menghapus rencana pengawasan.',
            irban: target?.irban,
          }),
        };
      });
      showToast(`Rencana Pengawasan ${deletedCode} berhasil dihapus.`, 'info');
    },
    [appendAuditEntry, showToast]
  );

  const convertRanwasToAssignment = useCallback(
    (ranwasId: string, submitDirectly = true): AssignmentRecord | null => {
      const plan = state.ranwasItems.find((r) => r.id === ranwasId);
      if (!plan) return null;

      if (plan.convertedAssignmentId) {
        const existingAsg = state.assignments.find((a) => a.id === plan.convertedAssignmentId);
        if (existingAsg) {
          showToast(
            `Ranwas ${plan.kodeRanwas} sudah dikonversi ke ${existingAsg.nomorRegister}.`,
            'info'
          );
          return existingAsg;
        }
      }

      let maxSeq = 149;
      state.assignments.forEach((a) => {
        const m = a.nomorRegister.match(/PA-\d{4}-(\d+)/);
        if (m) {
          const num = parseInt(m[1], 10);
          if (num > maxSeq) maxSeq = num;
        }
      });
      const nomorRegister = `PA-${plan.tahun}-${String(maxSeq + 1).padStart(4, '0')}`;

      const startMs = plan.dpp.periodeMulai ? new Date(plan.dpp.periodeMulai).getTime() : NaN;
      const endMs = plan.dpp.periodeSelesai ? new Date(plan.dpp.periodeSelesai).getTime() : NaN;
      const computedDays =
        Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
          ? Math.max(1, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)) + 1)
          : plan.pia.estimasiHari || 5;

      const matchedOpd = state.masterOpd.find(
        (o) => o.nama.toLowerCase() === plan.opdNama.toLowerCase()
      );
      const opdTargets: OpdTarget[] =
        plan.opdTargets && plan.opdTargets.length > 0
          ? plan.opdTargets.map((t, idx) => ({
              id: t.id || `t-rw-${Date.now()}-${idx}`,
              kategoriEntitas: t.kategoriEntitas || plan.kategoriEntitas || 'OPD',
              opdName: t.opdName || plan.opdNama || 'OPD Terkait',
              auditiName: t.auditiName || plan.pimpinanAuditi || '-',
              tujuanSppd: t.tujuanSppd || plan.dpp.lokasi || t.opdName || 'Kabupaten Sumedang',
              alamat: t.alamat || plan.alamatAuditi || 'Kabupaten Sumedang',
            }))
          : [
              {
                id: `t-rw-${Date.now()}`,
                kategoriEntitas: plan.kategoriEntitas || matchedOpd?.kategori || 'OPD',
                opdName: plan.opdNama || plan.dpp.objekPengawasan || 'OPD Terkait',
                auditiName: plan.pimpinanAuditi || matchedOpd?.pimpinan || '-',
                tujuanSppd: plan.dpp.lokasi || plan.opdNama || 'Kabupaten Sumedang',
                alamat: plan.alamatAuditi || matchedOpd?.alamat || 'Kabupaten Sumedang',
              },
            ];

      const fallbackTeam = [];
      if (plan.dpp.susunanTim.length > 0) {
        fallbackTeam.push(...plan.dpp.susunanTim);
      } else {
        const findPeg = (name: string) =>
          state.masterPegawai.find((p) => p.nama.toLowerCase() === name.toLowerCase());
        const pj = findPeg(plan.penanggungJawab);
        const pt = findPeg(plan.pengendaliTeknis);
        const kt = findPeg(plan.ketuaTim);
        if (plan.penanggungJawab) {
          fallbackTeam.push({
            id: `tm-rw-pj-${Date.now()}`,
            role: 'Penanggung Jawab (PJ)' as const,
            name: plan.penanggungJawab,
            nip: pj?.nip || '-',
            pangkat: pj?.pangkat || '-',
            jabatan: pj?.jabatan || 'Inspektur Daerah',
            days: Math.min(2, computedDays),
          });
        }
        if (plan.pengendaliTeknis) {
          fallbackTeam.push({
            id: `tm-rw-pt-${Date.now()}`,
            role: 'Pengendali Teknis (PT)' as const,
            name: plan.pengendaliTeknis,
            nip: pt?.nip || '-',
            pangkat: pt?.pangkat || '-',
            jabatan: pt?.jabatan || 'Pengendali Teknis',
            days: Math.min(5, computedDays),
          });
        }
        if (plan.ketuaTim) {
          fallbackTeam.push({
            id: `tm-rw-kt-${Date.now()}`,
            role: 'Ketua Tim (KT)' as const,
            name: plan.ketuaTim,
            nip: kt?.nip || '-',
            pangkat: kt?.pangkat || '-',
            jabatan: kt?.jabatan || 'Ketua Tim',
            days: computedDays,
          });
        }
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      const created = createOrUpdateAssignment(
        {
          nomorRegister,
          tahunAnggaran: plan.tahun,
          jenisPenugasan: plan.jenisPenugasan,
          irban: plan.irban,
          namaPenugasan: plan.judul,
          uraianPenugasan:
            plan.dpp.tujuanPengawasan ||
            plan.pia.sasaranStrategis ||
            `Pelaksanaan pengawasan hasil Ranwas ${plan.kodeRanwas}`,
          dasarSp:
            plan.dpp.dasarPenugasan ||
            `Program Kerja Pengawasan Tahunan (PKPT) Tahun ${plan.tahun}`,
          opdTargets,
          modeReviewSheet: 'Satu Halaman per OPD',
          team: fallbackTeam,
          tanggalMulai: plan.dpp.periodeMulai || todayIso,
          tanggalSelesai: plan.dpp.periodeSelesai || todayIso,
          tanggalPengajuan: todayIso,
          hariKerja: computedDays,
          kodeAkunAnggaran: '5.1.02.04.01.0003',
          alatAngkutan: plan.dpp.alatAngkutan || 'Kendaraan Dinas',
          biayaEstimasi: plan.dpp.biayaOperasional || plan.pia.estimasiAnggaran || 0,
          status: submitDirectly ? 'Diajukan' : 'Draft',
          pengusulName: activeUser.name,
          verificationChecklist: {
            uraianDanDasar: Boolean(plan.dpp.dasarPenugasan),
            dataOpdDanAuditi: Boolean(plan.opdNama),
            susunanTimAktif: fallbackTeam.length > 0,
            jadwalEfektif: Boolean(plan.dpp.periodeMulai && plan.dpp.periodeSelesai),
          },
        },
        submitDirectly
      );

      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        ranwasItems: prev.ranwasItems.map((r) =>
          r.id === ranwasId
            ? {
                ...r,
                status: 'TERBIT_SPT',
                updatedAt: nowIso,
                convertedAssignmentId: created.id,
                convertedNomorRegister: created.nomorRegister,
                reviewNotes: [
                  ...r.reviewNotes,
                  {
                    id: `rev-${Date.now()}`,
                    timestamp: nowIso,
                    reviewer: activeUser.name,
                    role: activeUser.roleLabel,
                    tahap: 'Konversi SPT',
                    keputusan: 'Terbitkan SPT',
                    komentar: `Dikonversi menjadi Usulan Penugasan ${created.nomorRegister} (${submitDirectly ? 'Diajukan' : 'Draft'}).`,
                  },
                ],
                auditTrail: [
                  ...r.auditTrail,
                  {
                    id: `aud-rw-${Date.now()}`,
                    timestamp: nowIso,
                    actor: activeUser.name,
                    role: activeUser.roleLabel,
                    aksi: 'Konversi ke Usulan / SPT',
                    detail: `Register Usulan ${created.nomorRegister} dibuat dari ${r.kodeRanwas}.`,
                  },
                ],
              }
            : r
        ),
      }));

      showToast(
        `${plan.kodeRanwas} berhasil dikonversi menjadi Usulan Penugasan ${created.nomorRegister}.`,
        'success'
      );
      return created;
    },
    [
      activeUser.name,
      activeUser.roleLabel,
      createOrUpdateAssignment,
      showToast,
      state.assignments,
      state.masterOpd,
      state.masterPegawai,
      state.ranwasItems,
    ]
  );

  const uploadKmDocument = useCallback(
    (payload: KmUploadPayload) => {
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const req = prev.kmRequirements.find((r) => r.id === payload.requirementId);
        if (!req) return prev;
        const existing = prev.kmDocuments.find(
          (d) =>
            d.assignmentId === payload.assignmentId &&
            d.requirementId === payload.requirementId
        );
        if (existing?.isLocked || existing?.status === 'FINAL') return prev;

        const nextVersion = (existing?.currentVersion || 0) + 1;
        if (payload.fileObj) {
          cacheKmSessionFile(
            payload.assignmentId,
            payload.requirementId,
            nextVersion,
            payload.fileObj
          );
        }

        const actor =
          prev.userProfiles.find((u) => u.id === prev.activeUserId) ||
          prev.userProfiles[0] ||
          USER_PROFILES[0];

        const nextStatus =
          existing?.status === 'PERLU_PERBAIKAN' || existing?.status === 'REVISI'
            ? 'REVIEW_ULANG'
            : 'DIUPLOAD';

        const newVersion = {
          id: `km-ver-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          versionNumber: nextVersion,
          versionLabel: `V${nextVersion}`,
          fileName: payload.fileName,
          fileSizeBytes: payload.fileSizeBytes,
          mimeType: payload.mimeType || 'application/octet-stream',
          changeNotes: payload.changeNotes.trim() || `Unggah versi V${nextVersion}`,
          uploadedBy: actor.name,
          uploadedByRole: actor.roleLabel || actor.role,
          uploadedAt: nowIso,
        };

        const updatedDoc: KmAssignmentDocument = {
          id: existing?.id || `km-doc-${payload.assignmentId}-${req.id}`,
          assignmentId: payload.assignmentId,
          requirementId: req.id,
          requirementCode: req.code,
          requirementName: req.name,
          stage: req.stage,
          isMandatory: req.isMandatory,
          status: nextStatus,
          documentNumber: payload.documentNumber?.trim() || existing?.documentNumber,
          documentDate: payload.documentDate || existing?.documentDate,
          title: payload.title?.trim() || existing?.title || req.name,
          description: payload.description?.trim() || existing?.description,
          currentVersion: nextVersion,
          currentFileName: payload.fileName,
          currentFileSizeBytes: payload.fileSizeBytes,
          currentMimeType: payload.mimeType || 'application/octet-stream',
          lastUploadedBy: actor.name,
          lastUploadedAt: nowIso,
          lastReviewedBy: existing?.lastReviewedBy,
          lastReviewedAt: existing?.lastReviewedAt,
          lastReviewNotes: existing?.lastReviewNotes,
          approvedBy: undefined,
          approvedAt: undefined,
          finalizedBy: undefined,
          finalizedAt: undefined,
          isLocked: false,
          versions: [newVersion, ...(existing?.versions || [])],
          reviews: existing?.reviews || [],
          updatedAt: nowIso,
        };

        const nextKmDocs = existing
          ? prev.kmDocuments.map((d) => (d.id === existing.id ? updatedDoc : d))
          : [updatedDoc, ...prev.kmDocuments];

        const assignment = prev.assignments.find((a) => a.id === payload.assignmentId);
        return {
          ...prev,
          kmDocuments: nextKmDocs,
          auditLogs: appendAuditEntry(prev, {
            category: 'Dokumen',
            action: nextVersion > 1 ? 'Unggah Revisi Dokumen KM' : 'Unggah Dokumen KM',
            targetRef: `${req.code} (${assignment?.nomorRegister || payload.assignmentId})`,
            detail: `${req.name} versi V${nextVersion} (${payload.fileName}) diunggah oleh ${actor.name}.`,
            irban: assignment?.irban,
          }),
        };
      });
      showToast('Dokumen kendali mutu berhasil diunggah.', 'success');
    },
    [appendAuditEntry, showToast]
  );

  const submitKmReview = useCallback(
    (payload: KmReviewPayload) => {
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const existing = prev.kmDocuments.find(
          (d) =>
            d.assignmentId === payload.assignmentId &&
            d.requirementId === payload.requirementId
        );
        if (!existing || existing.isLocked || existing.status === 'FINAL') return prev;

        const actor =
          prev.userProfiles.find((u) => u.id === prev.activeUserId) ||
          prev.userProfiles[0] ||
          USER_PROFILES[0];

        const nextStatus = KM_REVIEW_TO_DOC_STATUS[payload.status];
        const reviewEntry = {
          id: `km-rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          versionNumber: existing.currentVersion || 1,
          reviewerName: actor.name,
          reviewerRole: actor.roleLabel || actor.role,
          status: payload.status,
          notes: payload.notes.trim(),
          recommendation: payload.recommendation?.trim() || undefined,
          reviewedAt: nowIso,
        };

        const updatedDoc: KmAssignmentDocument = {
          ...existing,
          status: nextStatus,
          lastReviewedBy: actor.name,
          lastReviewedAt: nowIso,
          lastReviewNotes: payload.notes.trim(),
          approvedBy: payload.status === 'DISETUJUI' ? actor.name : existing.approvedBy,
          approvedAt: payload.status === 'DISETUJUI' ? nowIso : existing.approvedAt,
          reviews: [reviewEntry, ...existing.reviews],
          updatedAt: nowIso,
        };

        const assignment = prev.assignments.find((a) => a.id === payload.assignmentId);
        return {
          ...prev,
          kmDocuments: prev.kmDocuments.map((d) =>
            d.id === existing.id ? updatedDoc : d
          ),
          auditLogs: appendAuditEntry(prev, {
            category: 'Dokumen',
            action: 'Reviu Dokumen KM',
            targetRef: `${existing.requirementCode} (${assignment?.nomorRegister || payload.assignmentId})`,
            detail: `Hasil reviu: ${payload.status} — ${payload.notes.trim()}`,
            irban: assignment?.irban,
          }),
        };
      });
      showToast('Hasil reviu kendali mutu berhasil disimpan.', 'success');
    },
    [appendAuditEntry, showToast]
  );

  const approveKmDocument = useCallback(
    (assignmentId: string, requirementId: string) => {
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const existing = prev.kmDocuments.find(
          (d) => d.assignmentId === assignmentId && d.requirementId === requirementId
        );
        if (!existing || existing.isLocked || existing.status === 'FINAL') return prev;

        const actor =
          prev.userProfiles.find((u) => u.id === prev.activeUserId) ||
          prev.userProfiles[0] ||
          USER_PROFILES[0];

        const assignment = prev.assignments.find((a) => a.id === assignmentId);
        return {
          ...prev,
          kmDocuments: prev.kmDocuments.map((d) =>
            d.id === existing.id
              ? {
                  ...d,
                  status: 'DISETUJUI',
                  approvedBy: actor.name,
                  approvedAt: nowIso,
                  updatedAt: nowIso,
                }
              : d
          ),
          auditLogs: appendAuditEntry(prev, {
            category: 'Persetujuan',
            action: 'Persetujuan Dokumen KM',
            targetRef: `${existing.requirementCode} (${assignment?.nomorRegister || assignmentId})`,
            detail: `${existing.requirementName} disetujui oleh ${actor.name}.`,
            irban: assignment?.irban,
          }),
        };
      });
      showToast('Dokumen kendali mutu disetujui.', 'success');
    },
    [appendAuditEntry, showToast]
  );

  const finalizeKmDocument = useCallback(
    (assignmentId: string, requirementId: string) => {
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const existing = prev.kmDocuments.find(
          (d) => d.assignmentId === assignmentId && d.requirementId === requirementId
        );
        if (!existing || existing.isLocked || existing.status === 'FINAL') return prev;

        const actor =
          prev.userProfiles.find((u) => u.id === prev.activeUserId) ||
          prev.userProfiles[0] ||
          USER_PROFILES[0];

        const assignment = prev.assignments.find((a) => a.id === assignmentId);
        return {
          ...prev,
          kmDocuments: prev.kmDocuments.map((d) =>
            d.id === existing.id
              ? {
                  ...d,
                  status: 'FINAL',
                  isLocked: true,
                  approvedBy: d.approvedBy || actor.name,
                  approvedAt: d.approvedAt || nowIso,
                  finalizedBy: actor.name,
                  finalizedAt: nowIso,
                  updatedAt: nowIso,
                }
              : d
          ),
          auditLogs: appendAuditEntry(prev, {
            category: 'Persetujuan',
            action: 'Finalisasi & Kunci Dokumen KM',
            targetRef: `${existing.requirementCode} (${assignment?.nomorRegister || assignmentId})`,
            detail: `${existing.requirementName} difinalkan dan dikunci oleh ${actor.name}.`,
            irban: assignment?.irban,
          }),
        };
      });
      showToast('Dokumen berhasil difinalkan dan dikunci.', 'success');
    },
    [appendAuditEntry, showToast]
  );

  const createKmRequirement = useCallback(
    (req: Omit<KmDocumentRequirement, 'id' | 'updatedAt'>) => {
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const created: KmDocumentRequirement = {
          ...req,
          id: `km-req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          code: req.code.trim().toUpperCase(),
          name: req.name.trim(),
          updatedAt: nowIso,
        };
        return {
          ...prev,
          kmRequirements: [...prev.kmRequirements, created],
          auditLogs: appendAuditEntry(prev, {
            category: 'Dokumen',
            action: 'Tambah Persyaratan Dokumen KM',
            targetRef: created.code,
            detail: `Menambahkan persyaratan "${created.name}" pada tahap ${created.stage}.`,
          }),
        };
      });
      showToast('Persyaratan dokumen KM berhasil ditambahkan.', 'success');
    },
    [appendAuditEntry, showToast]
  );

  const updateKmRequirement = useCallback(
    (id: string, partial: Partial<Omit<KmDocumentRequirement, 'id'>>) => {
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const target = prev.kmRequirements.find((r) => r.id === id);
        if (!target) return prev;
        const updated: KmDocumentRequirement = {
          ...target,
          ...partial,
          code: (partial.code ?? target.code).trim().toUpperCase(),
          name: (partial.name ?? target.name).trim(),
          updatedAt: nowIso,
        };
        return {
          ...prev,
          kmRequirements: prev.kmRequirements.map((r) => (r.id === id ? updated : r)),
          auditLogs: appendAuditEntry(prev, {
            category: 'Dokumen',
            action: 'Perbarui Persyaratan Dokumen KM',
            targetRef: updated.code,
            detail: `Memperbarui persyaratan "${updated.name}".`,
          }),
        };
      });
      showToast('Persyaratan dokumen KM diperbarui.', 'success');
    },
    [appendAuditEntry, showToast]
  );

  const toggleKmRequirementActive = useCallback(
    (id: string) => {
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const target = prev.kmRequirements.find((r) => r.id === id);
        if (!target) return prev;
        const nextActive = !target.isActive;
        return {
          ...prev,
          kmRequirements: prev.kmRequirements.map((r) =>
            r.id === id ? { ...r, isActive: nextActive, updatedAt: nowIso } : r
          ),
          auditLogs: appendAuditEntry(prev, {
            category: 'Dokumen',
            action: nextActive
              ? 'Aktifkan Persyaratan Dokumen KM'
              : 'Nonaktifkan Persyaratan Dokumen KM',
            targetRef: target.code,
            detail: `${target.name} kini ${nextActive ? 'aktif' : 'nonaktif'}.`,
          }),
        };
      });
      showToast('Status persyaratan dokumen KM diperbarui.', 'info');
    },
    [appendAuditEntry, showToast]
  );

  const deleteKmRequirement = useCallback(
    (id: string) => {
      setState((prev) => {
        const target = prev.kmRequirements.find((r) => r.id === id);
        if (!target) return prev;
        return {
          ...prev,
          kmRequirements: prev.kmRequirements.filter((r) => r.id !== id),
          auditLogs: appendAuditEntry(prev, {
            category: 'Dokumen',
            action: 'Hapus Template Persyaratan Dokumen',
            targetRef: target.code,
            detail: `Menghapus template persyaratan "${target.name}" dari Master Dokumen & KM.`,
          }),
        };
      });
      showToast('Template persyaratan dokumen dihapus.', 'info');
    },
    [appendAuditEntry, showToast]
  );

  const buildFullBackupPayload = useCallback((): BackupPayload => {
    return {
      version: '1.1',
      appName: 'PENUGASAN APIP SUMEDANG',
      exportedAt: new Date().toISOString(),
      data: {
        assignments: state.assignments,
        documents: state.documents,
        pkptItems: state.pkptItems,
        ranwasItems: state.ranwasItems,
        kmRequirements: state.kmRequirements,
        kmDocuments: state.kmDocuments,
        masterOpd: state.masterOpd,
        masterPegawai: state.masterPegawai,
        masterJenisPengawasan: state.masterJenisPengawasan,
        masterPenanggungJawab: state.masterPenanggungJawab,
        masterJabatan: state.masterJabatan,
        masterPangkat: state.masterPangkat,
        settings: state.settings,
        notifications: state.notifications,
        activeUserId: state.activeUserId,
        tahunAnggaran: state.tahunAnggaran,
        userProfiles: state.userProfiles,
        rolePermissions: state.rolePermissions,
        auditLogs: state.auditLogs,
        docTemplates: state.docTemplates,
      },
    };
  }, [state]);

  const makeBackupFileName = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(
      now.getHours()
    )}${pad(now.getMinutes())}`;
    return `Backup_APIP_Sumedang_${stamp}.json`;
  };

  const downloadFullBackup = useCallback(() => {
    const payload = buildFullBackupPayload();
    const jsonString = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const fileName = makeBackupFileName();
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`Backup keseluruhan berhasil diunduh (${fileName}).`, 'success');
  }, [buildFullBackupPayload, showToast]);

  const restoreFullBackup = useCallback(
    (rawData: Partial<PersistedState>) => {
      const normalizedSettings = normalizeSettings(rawData.settings);
      const nextAssignments = Array.isArray(rawData.assignments)
        ? rawData.assignments
        : state.assignments;
      const nextDocuments = Array.isArray(rawData.documents)
        ? rawData.documents
        : state.documents;
      const nextMasterOpd = Array.isArray(rawData.masterOpd)
        ? rawData.masterOpd.map((o) => normalizeMasterOpd(o))
        : state.masterOpd;
      const nextMasterPegawai = Array.isArray(rawData.masterPegawai)
        ? rawData.masterPegawai
        : state.masterPegawai;
      const nextMasterJenis = Array.isArray(rawData.masterJenisPengawasan)
        ? rawData.masterJenisPengawasan
        : INITIAL_MASTER_JENIS_PENGAWASAN;
      const nextMasterPj = normalizePenanggungJawabOrder(
        Array.isArray(rawData.masterPenanggungJawab) && rawData.masterPenanggungJawab.length > 0
          ? ensureCanonicalPenanggungJawab(
              rawData.masterPenanggungJawab,
              INITIAL_MASTER_PENANGGUNG_JAWAB
            )
          : INITIAL_MASTER_PENANGGUNG_JAWAB
      );
      const nextMasterJabatan =
        Array.isArray(rawData.masterJabatan) && rawData.masterJabatan.length > 0
          ? rawData.masterJabatan
          : INITIAL_MASTER_JABATAN;
      const nextMasterPangkat =
        Array.isArray(rawData.masterPangkat) && rawData.masterPangkat.length > 0
          ? rawData.masterPangkat
          : INITIAL_MASTER_PANGKAT;
      const nextNotifications = Array.isArray(rawData.notifications)
        ? rawData.notifications
        : [];
      const nextUserProfiles = syncUserProfilesFromPegawai(
        normalizeUserProfiles(rawData.userProfiles),
        nextMasterPegawai,
        {
          activeUserId: state.activeUserId,
          fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
        }
      ).next;
      const nextRolePermissions = normalizeRolePermissions(rawData.rolePermissions);
      const nextAuditLogs = Array.isArray(rawData.auditLogs)
        ? rawData.auditLogs.slice(0, MAX_AUDIT_LOGS)
        : state.auditLogs;
      const nextDocTemplates = normalizeDocTemplates(rawData.docTemplates);
      const nextUserId =
        rawData.activeUserId && nextUserProfiles.some((u) => u.id === rawData.activeUserId)
          ? rawData.activeUserId
          : nextUserProfiles[0].id;
      const nextTahun =
        typeof rawData.tahunAnggaran === 'number' && Number.isFinite(rawData.tahunAnggaran)
          ? rawData.tahunAnggaran
          : normalizedSettings.defaultTahunAnggaran;

      const nextPkptItems =
        Array.isArray(rawData.pkptItems) && rawData.pkptItems.length > 0
          ? rawData.pkptItems
          : state.pkptItems;
      const nextRanwasItems =
        Array.isArray(rawData.ranwasItems) && rawData.ranwasItems.length > 0
          ? rawData.ranwasItems
          : state.ranwasItems;
      const nextKmRequirements =
        Array.isArray(rawData.kmRequirements) && rawData.kmRequirements.length > 0
          ? rawData.kmRequirements
          : state.kmRequirements;
      const nextKmDocuments = Array.isArray(rawData.kmDocuments)
        ? rawData.kmDocuments
        : state.kmDocuments;

      const restored: PersistedState = {
        assignments: nextAssignments,
        documents: nextDocuments,
        pkptItems: nextPkptItems,
        ranwasItems: nextRanwasItems,
        kmRequirements: nextKmRequirements,
        kmDocuments: nextKmDocuments,
        masterOpd: nextMasterOpd,
        masterPegawai: nextMasterPegawai,
        masterJenisPengawasan: nextMasterJenis,
        masterPenanggungJawab: nextMasterPj,
        masterJabatan: nextMasterJabatan,
        masterPangkat: nextMasterPangkat,
        settings: normalizedSettings,
        notifications: nextNotifications,
        activeUserId: nextUserId,
        tahunAnggaran: nextTahun,
        userProfiles: nextUserProfiles,
        rolePermissions: nextRolePermissions,
        auditLogs: nextAuditLogs,
        docTemplates: nextDocTemplates,
      };
      restored.auditLogs = appendAuditEntry(restored, {
        category: 'Pengaturan',
        action: 'Restore Data Keseluruhan',
        detail: `Pulihkan ${nextAssignments.length} penugasan, ${nextMasterOpd.length} entitas, ${nextMasterPegawai.length} pegawai.`,
      });
      setState(restored);
      showToast(
        `Restore selesai: ${nextAssignments.length} penugasan, ${nextMasterOpd.length} entitas auditi, dan ${nextMasterPegawai.length} pegawai dipulihkan.`,
        'success'
      );
    },
    [
      appendAuditEntry,
      showToast,
      state.assignments,
      state.auditLogs,
      state.documents,
      state.masterOpd,
      state.masterPegawai,
      state.pkptItems,
      state.ranwasItems,
      state.kmRequirements,
      state.kmDocuments,
    ]
  );

  const resetAllData = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    const defaultUsers = syncUserProfilesFromPegawai(USER_PROFILES, INITIAL_MASTER_PEGAWAI, {
      activeUserId: USER_PROFILES[0].id,
      fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
    }).next;
    setState({
      assignments: INITIAL_ASSIGNMENTS,
      documents: INITIAL_DOCUMENTS,
      pkptItems: INITIAL_PKPT_PROGRAMS,
      ranwasItems: INITIAL_RANWAS_PLANS,
      kmRequirements: INITIAL_KM_REQUIREMENTS,
      kmDocuments: buildInitialKmDocuments(INITIAL_ASSIGNMENTS, INITIAL_KM_REQUIREMENTS),
      masterOpd: INITIAL_MASTER_OPD,
      masterPegawai: INITIAL_MASTER_PEGAWAI,
      masterJenisPengawasan: INITIAL_MASTER_JENIS_PENGAWASAN,
      masterPenanggungJawab: INITIAL_MASTER_PENANGGUNG_JAWAB,
      masterJabatan: INITIAL_MASTER_JABATAN,
      masterPangkat: INITIAL_MASTER_PANGKAT,
      settings: INITIAL_SETTINGS,
      notifications: INITIAL_NOTIFICATIONS,
      activeUserId: defaultUsers[0].id,
      tahunAnggaran: INITIAL_SETTINGS.defaultTahunAnggaran,
      userProfiles: defaultUsers,
      rolePermissions: { ...DEFAULT_ROLE_PERMISSIONS },
      auditLogs: INITIAL_AUDIT_LOGS,
      docTemplates: DOC_TEMPLATES.map((t) => ({ ...t })),
    });
    showToast('Data demo dikembalikan ke kondisi awal.', 'info');
  }, [showToast]);

  const clearNonMasterData = useCallback(
    (targetYear: number | 'ALL' = 'ALL') => {
      setState((prev) => {
        const actor =
          prev.userProfiles.find((u) => u.id === prev.activeUserId) ||
          prev.userProfiles[0] ||
          USER_PROFILES[0];

        if (targetYear === 'ALL') {
          const resetLog: SystemAuditLog = {
            id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: new Date().toISOString(),
            actorId: actor.id,
            actorName: actor.name,
            actorRole: actor.role,
            actorIrban: actor.irban,
            category: 'Pengaturan',
            action: 'Hapus Data Selain Master (Semua Tahun)',
            detail: `Menghapus ${prev.assignments.length} penugasan, ${prev.documents.length} dokumen hasil, ${prev.notifications.length} notifikasi, dan riwayat log lama. Seluruh data master tetap aman.`,
          };
          return {
            ...prev,
            assignments: [],
            documents: [],
            kmDocuments: [],
            notifications: [],
            auditLogs: [resetLog],
          };
        }

        const removedAssignments = prev.assignments.filter(
          (a) => a.tahunAnggaran === targetYear
        );
        const removedIds = new Set(removedAssignments.map((a) => a.id));
        const nextAssignments = prev.assignments.filter(
          (a) => a.tahunAnggaran !== targetYear
        );
        const nextDocuments = prev.documents.filter((d) => {
          if (removedIds.has(d.assignmentId)) return false;
          if (!prev.assignments.some((a) => a.id === d.assignmentId)) {
            return !d.folderPath.includes(`/${targetYear}/`);
          }
          return true;
        });
        const removedDocsCount = prev.documents.length - nextDocuments.length;
        const nextNotifications = prev.notifications.filter(
          (n) => !n.assignmentId || !removedIds.has(n.assignmentId)
        );
        const removedNotifCount = prev.notifications.length - nextNotifications.length;
        const resetLog: SystemAuditLog = {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.role,
          actorIrban: actor.irban,
          category: 'Pengaturan',
          action: `Hapus Data Selain Master (TA ${targetYear})`,
          targetRef: `TA ${targetYear}`,
          detail: `Menghapus ${removedAssignments.length} penugasan, ${removedDocsCount} dokumen hasil, dan ${removedNotifCount} notifikasi untuk Tahun Anggaran ${targetYear}. Data tahun lain dan seluruh data master tetap aman.`,
        };
        return {
          ...prev,
          assignments: nextAssignments,
          documents: nextDocuments,
          kmDocuments: prev.kmDocuments.filter((d) => !removedIds.has(d.assignmentId)),
          notifications: nextNotifications,
          auditLogs: [resetLog, ...prev.auditLogs],
        };
      });
      setSelectedAssignmentId(null);
      setEditingAssignmentId(null);
      showToast(
        targetYear === 'ALL'
          ? 'Seluruh data operasional selain data master berhasil dihapus. Data Master tetap aman.'
          : `Data operasional Tahun Anggaran ${targetYear} berhasil dihapus. Data tahun lain dan Data Master tetap aman.`,
        'success'
      );
    },
    [showToast]
  );

  const openAssignmentForEdit = useCallback(
    (id: string) => {
      if (!canAccessRoute('usulan')) {
        showToast(
          'Akses edit usulan dibatasi sesuai Role & Hak Akses yang diatur Admin.',
          'danger'
        );
        return;
      }
      setEditingAssignmentId(id);
      setActiveRouteState('usulan');
    },
    [canAccessRoute, showToast]
  );

  const openAssignmentInGenerator = useCallback(
    (id: string, tab: 'usulan' | 'km24' = 'usulan') => {
      if (!canAccessRoute('generator')) {
        showToast(
          'Akses Generator Dokumen dibatasi sesuai Role & Hak Akses yang diatur Admin.',
          'danger'
        );
        return;
      }
      setGeneratorInitialTab(tab);
      setSelectedAssignmentId(id);
      setActiveRouteState('generator');
    },
    [canAccessRoute, showToast]
  );

  const openKmGenerator = useCallback(
    (assignmentId?: string) => {
      if (!canAccessRoute('generator')) {
        showToast(
          'Akses Generator Dokumen dibatasi sesuai Role & Hak Akses yang diatur Admin.',
          'danger'
        );
        return;
      }
      setGeneratorInitialTab('km24');
      if (assignmentId) {
        setSelectedAssignmentId(assignmentId);
      }
      setActiveRouteState('generator');
    },
    [canAccessRoute, showToast]
  );

  const openMasterDokumenTab = useCallback(
    (tab: 'km' | 'usulan') => {
      if (!canAccessRoute('master-dokumen')) {
        showToast(
          'Akses Master Dokumen dibatasi sesuai Role & Hak Akses yang diatur Admin.',
          'danger'
        );
        return;
      }
      setMasterDokumenInitialTab(tab);
      setActiveRouteState('master-dokumen');
    },
    [canAccessRoute, showToast]
  );

  const handleDriveAuthExpired = useCallback(() => {
    setDriveConnected(false);
    setDriveUser(null);
    setDriveFiles([]);
    setDriveError('Sesi Google Drive berakhir. Silakan masuk kembali dengan Google.');
  }, []);

  const ensureDriveFolder = useCallback(
    async (folderName?: string): Promise<DriveFileItem | null> => {
      const token = await getAccessToken();
      if (!token) {
        handleDriveAuthExpired();
        return null;
      }
      const targetName = (folderName || state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG').trim();
      setDriveLoading(true);
      setDriveError(null);
      try {
        const folder = await findOrCreateFolder(token, targetName);
        setState((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            gdriveFolderName: folder.name,
            gdriveFolderId: folder.id,
          },
        }));
        const files = await listFolderFiles(token, folder.id);
        setDriveFiles(files);
        return folder;
      } catch (err) {
        const e = err as Error & { status?: number };
        if (e.status === 401) {
          handleDriveAuthExpired();
        } else {
          setDriveError(e.message || 'Gagal menyiapkan folder Google Drive.');
        }
        return null;
      } finally {
        setDriveLoading(false);
      }
    },
    [handleDriveAuthExpired, state.settings.gdriveFolderName]
  );

  const connectGoogleDrive = useCallback(async (): Promise<boolean> => {
    setDriveLoading(true);
    setDriveError(null);
    try {
      const result = await googleSignIn();
      setDriveUser(result.user);
      setDriveConnected(true);
      const folder = await findOrCreateFolder(
        result.accessToken,
        state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG'
      );
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          gdriveFolderName: folder.name,
          gdriveFolderId: folder.id,
        },
      }));
      const files = await listFolderFiles(result.accessToken, folder.id);
      setDriveFiles(files);
      showToast(`Google Drive terhubung ke akun ${result.user.email || result.user.displayName}.`, 'success');
      return true;
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal menghubungkan Google Drive. Pastikan pop-up diizinkan.';
      setDriveError(message);
      showToast(message, 'danger');
      return false;
    } finally {
      setDriveLoading(false);
    }
  }, [showToast, state.settings.gdriveFolderName]);

  const disconnectGoogleDrive = useCallback(async (): Promise<void> => {
    clearDriveTokenOnly();
    setDriveUser(null);
    setDriveConnected(false);
    setDriveFiles([]);
    setDriveError(null);
    showToast('Sesi Google Drive pada tab ini diputus. Sinkronisasi Cloud tetap aktif.', 'info');
  }, [showToast]);

  const pushStateToCloud = useCallback(
    (user: User, snapshot: PersistedState, forceAll = false): Promise<boolean> => {
      const runPush = async (): Promise<boolean> => {
        const meta = cloudMetaRef.current;
        if (meta.uid !== user.uid) return false;
        let wroteAny = false;
        setCloudSyncing(true);
        setCloudError(null);

        try {
          // 1. Save changed list sections
          for (const sectionId of LIST_SECTION_IDS) {
            const items = snapshot[sectionId] as unknown[];
            const comparableItems =
              sectionId === 'docTemplates'
                ? sanitizeDocTemplatesForCloud(items as DocumentTemplateConfig[])
                : sectionId === 'kmRequirements'
                ? sanitizeKmRequirementsForCloud(items as KmDocumentRequirement[])
                : stripUndefined(items);
            const hash = JSON.stringify(comparableItems);
            if (!forceAll && meta.sectionHashes.get(sectionId) === hash && meta.existingSections.has(sectionId)) {
              continue;
            }
            await saveListSection(user.uid, sectionId, items, meta.existingSections.has(sectionId));
            meta.existingSections.add(sectionId);
            meta.sectionHashes.set(sectionId, hash);
            wroteAny = true;
          }

          // 2. Save changed map sections (settings & rolePermissions)
          for (const mapId of MAP_SECTION_IDS) {
            const dataObj = snapshot[mapId] as unknown as Record<string, unknown>;
            const comparableData =
              mapId === 'settings'
                ? sanitizeSettingsForCloud(dataObj as unknown as AppSettings)
                : stripUndefined(dataObj);
            const hash = JSON.stringify(comparableData);
            if (!forceAll && meta.sectionHashes.get(mapId) === hash && meta.existingSections.has(mapId)) {
              continue;
            }
            await saveMapSection(user.uid, mapId, dataObj, meta.existingSections.has(mapId));
            meta.existingSections.add(mapId);
            meta.sectionHashes.set(mapId, hash);
            wroteAny = true;
          }

          // 3. Save changed chunked masterOpd
          const chunkRes = await saveOpdChunks(
            user.uid,
            snapshot.masterOpd,
            meta.opdChunkCount,
            forceAll ? new Map<number, string>() : meta.opdChunkHashes,
            meta.existingOpdChunkIndices
          );
          meta.opdChunkCount = chunkRes.nextChunkCount;
          meta.opdChunkHashes = chunkRes.nextChunkHashes;
          meta.existingOpdChunkIndices = chunkRes.nextChunkIndices;
          if (chunkRes.wroteAny) wroteAny = true;

          // 3B. Save changed chunked binary assets (KOP Dinas, Logo Aplikasi, Dokumen Template)
          const desiredAssets: { key: string; dataUrl?: string; fileName?: string }[] = [
            {
              key: KOP_ASSET_KEY,
              dataUrl: snapshot.settings.kopDinasDataUrl,
              fileName: snapshot.settings.kopDinasFileName,
            },
            {
              key: LOGO_ASSET_KEY,
              dataUrl: snapshot.settings.logoAplikasiDataUrl,
              fileName: snapshot.settings.logoAplikasiFileName,
            },
            ...snapshot.docTemplates.map((tpl) => ({
              key: getTemplateAssetKey(tpl.index),
              dataUrl: tpl.customFileDataUrl,
              fileName: tpl.customFileName,
            })),
            ...snapshot.kmRequirements.map((req) => ({
              key: getKmTemplateAssetKey(req.id),
              dataUrl: req.sampleTemplateDataUrl,
              fileName: req.sampleTemplateFileName,
            })),
          ];

          const activeAssetKeys = new Set(desiredAssets.map((a) => a.key));
          meta.assetHashes.forEach((oldFp, key) => {
            if (oldFp && key.startsWith('kmtpl_') && !activeAssetKeys.has(key)) {
              desiredAssets.push({ key, dataUrl: undefined, fileName: undefined });
            }
          });

          for (const asset of desiredAssets) {
            const fp = computeAssetFingerprint(asset.dataUrl);
            const prevFp = meta.assetHashes.get(asset.key) || '';
            const prevCount = meta.assetChunkCounts.get(asset.key) || 0;
            if (!forceAll && prevFp === fp && (!fp || prevCount > 0)) {
              continue;
            }
            const res = await saveAssetChunks(
              user.uid,
              asset.key,
              asset.dataUrl,
              asset.fileName,
              prevCount,
              meta.existingAssetChunkIds
            );
            const prefix = `${asset.key}__`;
            Array.from(meta.existingAssetChunkIds).forEach((id) => {
              if (id.startsWith(prefix)) meta.existingAssetChunkIds.delete(id);
            });
            res.nextChunkIds.forEach((id) => meta.existingAssetChunkIds.add(id));
            meta.assetChunkCounts.set(asset.key, res.nextChunkCount);
            meta.assetHashes.set(asset.key, fp);
            if (res.wroteAny) wroteAny = true;
          }

          // 4. Save workspace metadata if changed or new
          const metaHash = `${snapshot.tahunAnggaran}|${snapshot.activeUserId}|${meta.opdChunkCount}|${user.email || ''}|${user.displayName || ''}`;
          if (forceAll || !meta.existsWorkspace || meta.metaHash !== metaHash) {
            await saveWorkspaceMeta(
              user.uid,
              {
                email: user.email,
                displayName: user.displayName,
                tahunAnggaran: String(snapshot.tahunAnggaran),
                activeUserId: snapshot.activeUserId,
                opdChunkCount: meta.opdChunkCount,
              },
              meta.existsWorkspace
            );
            meta.existsWorkspace = true;
            meta.metaHash = metaHash;
            wroteAny = true;
          }

          if (wroteAny || forceAll) {
            setCloudLastSyncedAt(new Date().toISOString());
          }
          setCloudSynced(true);
          return true;
        } catch (err) {
          console.error('Cloud sync write error:', err);
          setCloudError('Gagal menyinkronkan perubahan ke penyimpanan cloud. Perubahan tetap tersimpan lokal.');
          return false;
        } finally {
          setCloudSyncing(false);
        }
      };

      const queued = pushLockRef.current.then(runPush, runPush);
      pushLockRef.current = queued;
      return queued;
    },
    []
  );

  // Hydrate once on sign-in & attach live cross-device listeners
  useEffect(() => {
    if (!cloudAuthReady || !cloudUser) return;
    let cancelled = false;
    let unsubscribeListeners: (() => void) | null = null;
    const uid = cloudUser.uid;

    const bootstrapCloud = async () => {
      setCloudSyncing(true);
      setCloudError(null);
      cloudMetaRef.current = {
        uid,
        existsWorkspace: false,
        existingSections: new Set<SectionId>(),
        existingOpdChunkIndices: new Set<number>(),
        existingAssetChunkIds: new Set<string>(),
        opdChunkCount: 0,
        sectionHashes: new Map<SectionId, string>(),
        opdChunkHashes: new Map<number, string>(),
        assetHashes: new Map<string, string>(),
        assetChunkCounts: new Map<string, number>(),
        metaHash: '',
        hydrated: false,
        applyingRemote: false,
      };

      try {
        const remote = await loadWorkspaceFromCloud(uid);
        if (cancelled) return;

        const meta = cloudMetaRef.current;
        meta.existsWorkspace = remote.hasRootDoc;
        meta.existingSections = new Set<SectionId>(remote.existingSections);
        meta.existingOpdChunkIndices = new Set<number>(remote.existingOpdChunkIndices);
        meta.existingAssetChunkIds = new Set<string>(remote.existingAssetChunkIds);
        meta.opdChunkCount = remote.opdChunkCount;
        meta.assetChunkCounts = new Map<string, number>(remote.assetChunkCounts);
        remote.assets.forEach((dataUrl, key) => {
          meta.assetHashes.set(key, computeAssetFingerprint(dataUrl));
        });

        if (remote.hasWorkspace) {
          const local = stateRef.current;
          const nextPegawai =
            Array.isArray(remote.masterPegawai) && remote.masterPegawai.length > 0
              ? remote.masterPegawai
              : local.masterPegawai;
          const nextOpd =
            Array.isArray(remote.masterOpd) && remote.masterOpd.length > 0
              ? remote.masterOpd.map((o) => normalizeMasterOpd(o))
              : local.masterOpd;
          const basePj =
            Array.isArray(remote.masterPenanggungJawab) && remote.masterPenanggungJawab.length > 0
              ? ensureCanonicalPenanggungJawab(
                  remote.masterPenanggungJawab,
                  INITIAL_MASTER_PENANGGUNG_JAWAB
                )
              : local.masterPenanggungJawab;
          const nextPj = normalizePenanggungJawabOrder(
            syncPenanggungJawabFromPegawai(basePj, nextPegawai).next
          );
          const nextJabatan = syncJabatanFromPegawai(
            Array.isArray(remote.masterJabatan) && remote.masterJabatan.length > 0
              ? remote.masterJabatan
              : local.masterJabatan,
            nextPegawai
          ).next;
          const nextPangkat = syncPangkatFromPegawai(
            Array.isArray(remote.masterPangkat) && remote.masterPangkat.length > 0
              ? remote.masterPangkat
              : local.masterPangkat,
            nextPegawai
          ).next;

          const resolvedKopDataUrl = remote.assets.has(KOP_ASSET_KEY)
            ? remote.assets.get(KOP_ASSET_KEY)
            : remote.settings?.kopDinasDataUrl
            ? remote.settings.kopDinasDataUrl
            : remote.settings && !remote.settings.kopDinasFileName
            ? undefined
            : local.settings.kopDinasDataUrl;

          const resolvedLogoDataUrl = remote.assets.has(LOGO_ASSET_KEY)
            ? remote.assets.get(LOGO_ASSET_KEY)
            : remote.settings?.logoAplikasiDataUrl
            ? remote.settings.logoAplikasiDataUrl
            : remote.settings && !remote.settings.logoAplikasiFileName
            ? undefined
            : local.settings.logoAplikasiDataUrl;

          const mergedSettingsRaw = remote.settings
            ? {
                ...local.settings,
                ...remote.settings,
                kopDinasDataUrl: resolvedKopDataUrl,
                logoAplikasiDataUrl: resolvedLogoDataUrl,
              }
            : {
                ...local.settings,
                kopDinasDataUrl: resolvedKopDataUrl,
                logoAplikasiDataUrl: resolvedLogoDataUrl,
              };
          const nextSettings = normalizeSettings(mergedSettingsRaw);
          const baseUsers = remote.userProfiles
            ? normalizeUserProfiles(remote.userProfiles)
            : local.userProfiles;
          const nextUsers = syncUserProfilesFromPegawai(baseUsers, nextPegawai, {
            activeUserId: remote.activeUserId || local.activeUserId,
            fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
          }).next;
          const nextRoles = remote.rolePermissions
            ? normalizeRolePermissions(remote.rolePermissions)
            : local.rolePermissions;

          const localTplMap = new Map(local.docTemplates.map((t) => [t.index, t]));
          const baseDocTemplates = remote.docTemplates
            ? normalizeDocTemplates(remote.docTemplates)
            : local.docTemplates;
          const nextDocTemplates = baseDocTemplates.map((tpl) => {
            const key = getTemplateAssetKey(tpl.index);
            const localMatch = localTplMap.get(tpl.index);
            const resolvedFileDataUrl = remote.assets.has(key)
              ? remote.assets.get(key)
              : tpl.customFileDataUrl
              ? tpl.customFileDataUrl
              : remote.docTemplates && !tpl.customFileName
              ? undefined
              : localMatch?.customFileDataUrl;
            return {
              ...tpl,
              customFileDataUrl: resolvedFileDataUrl,
            };
          });

          const localKmReqMap = new Map(local.kmRequirements.map((r) => [r.id, r]));
          const baseKmRequirements =
            Array.isArray(remote.kmRequirements) && remote.kmRequirements.length > 0
              ? remote.kmRequirements
              : local.kmRequirements;
          const nextKmRequirements = baseKmRequirements.map((req) => {
            const key = getKmTemplateAssetKey(req.id);
            const localMatch = localKmReqMap.get(req.id);
            const resolvedDataUrl = remote.assets.has(key)
              ? remote.assets.get(key)
              : req.sampleTemplateDataUrl
              ? req.sampleTemplateDataUrl
              : remote.kmRequirements && !req.sampleTemplateFileName
              ? undefined
              : localMatch?.sampleTemplateDataUrl;
            return {
              ...req,
              sampleTemplateDataUrl: resolvedDataUrl,
            };
          });

          const nextState: PersistedState = {
            assignments:
              Array.isArray(remote.assignments) && remote.assignments.length > 0
                ? remote.assignments
                : local.assignments,
            documents: Array.isArray(remote.documents) ? remote.documents : local.documents,
            pkptItems:
              Array.isArray(remote.pkptItems) && remote.pkptItems.length > 0
                ? remote.pkptItems
                : local.pkptItems,
            ranwasItems:
              Array.isArray(remote.ranwasItems) && remote.ranwasItems.length > 0
                ? remote.ranwasItems
                : local.ranwasItems,
            kmRequirements: nextKmRequirements,
            kmDocuments: Array.isArray(remote.kmDocuments)
              ? remote.kmDocuments
              : local.kmDocuments,
            masterOpd: nextOpd,
            masterPegawai: nextPegawai,
            masterJenisPengawasan:
              Array.isArray(remote.masterJenisPengawasan) &&
              remote.masterJenisPengawasan.length > 0
                ? remote.masterJenisPengawasan
                : local.masterJenisPengawasan,
            masterPenanggungJawab: nextPj,
            masterJabatan: nextJabatan,
            masterPangkat: nextPangkat,
            settings: nextSettings,
            notifications: Array.isArray(remote.notifications)
              ? remote.notifications
              : local.notifications,
            activeUserId:
              remote.activeUserId && nextUsers.some((u) => u.id === remote.activeUserId)
                ? remote.activeUserId
                : nextUsers[0]?.id || local.activeUserId,
            tahunAnggaran: Number(remote.tahunAnggaran) || nextSettings.defaultTahunAnggaran,
            userProfiles: nextUsers,
            rolePermissions: nextRoles,
            auditLogs: Array.isArray(remote.auditLogs)
              ? remote.auditLogs.slice(0, MAX_AUDIT_LOGS)
              : local.auditLogs,
            docTemplates: nextDocTemplates,
          };

          // Seed hashes from remote snapshot to avoid redundant no-op writes
          for (const sectionId of LIST_SECTION_IDS) {
            if (remote.existingSections.has(sectionId)) {
              const rawItems = (remote as unknown as Record<string, unknown>)[sectionId];
              if (Array.isArray(rawItems)) {
                const comparable =
                  sectionId === 'docTemplates'
                    ? sanitizeDocTemplatesForCloud(rawItems as DocumentTemplateConfig[])
                    : sectionId === 'kmRequirements'
                    ? sanitizeKmRequirementsForCloud(rawItems as KmDocumentRequirement[])
                    : stripUndefined(rawItems);
                meta.sectionHashes.set(sectionId, JSON.stringify(comparable));
              }
            }
          }
          if (remote.settings) {
            meta.sectionHashes.set(
              'settings',
              JSON.stringify(sanitizeSettingsForCloud(nextSettings))
            );
          }
          if (remote.rolePermissions) {
            meta.sectionHashes.set('rolePermissions', JSON.stringify(stripUndefined(nextRoles)));
          }
          const remoteChunks = chunkMasterOpd(nextOpd);
          remoteChunks.forEach((chunk, idx) => {
            meta.opdChunkHashes.set(idx, JSON.stringify(stripUndefined(chunk)));
          });
          meta.metaHash = `${nextState.tahunAnggaran}|${nextState.activeUserId}|${remoteChunks.length}|${cloudUser.email || ''}|${cloudUser.displayName || ''}`;

          // Cek apakah ada aset lokal yang belum terunggah ke assetChunks cloud (migrasi otomatis)
          const hasUnmigratedLocalAsset =
            (Boolean(nextSettings.kopDinasDataUrl) && !remote.assets.has(KOP_ASSET_KEY)) ||
            (Boolean(nextSettings.logoAplikasiDataUrl) && !remote.assets.has(LOGO_ASSET_KEY)) ||
            nextDocTemplates.some(
              (tpl) =>
                Boolean(tpl.customFileDataUrl) && !remote.assets.has(getTemplateAssetKey(tpl.index))
            ) ||
            nextKmRequirements.some(
              (req) =>
                Boolean(req.sampleTemplateDataUrl) &&
                !remote.assets.has(getKmTemplateAssetKey(req.id))
            );

          meta.applyingRemote = true;
          setState(nextState);
          setTimeout(() => {
            cloudMetaRef.current.applyingRemote = false;
          }, 0);
          meta.hydrated = true;
          setCloudSynced(true);
          setCloudLastSyncedAt(new Date().toISOString());

          if ((hasUnmigratedLocalAsset || !remote.hasRootDoc) && !cancelled) {
            void pushStateToCloud(cloudUser, nextState, false);
          }
        } else {
          // Brand-new account: seed cloud once with current local data
          meta.hydrated = true;
          await pushStateToCloud(cloudUser, stateRef.current, true);
        }

        if (cancelled) return;
        unsubscribeListeners = subscribeWorkspaceUpdates(uid, {
          onSectionUpdate: (sectionId, payload) => {
            const currentMeta = cloudMetaRef.current;
            if (currentMeta.uid !== uid || !currentMeta.hydrated) return;
            const comparablePayload =
              sectionId === 'settings' && !Array.isArray(payload)
                ? sanitizeSettingsForCloud(payload as unknown as AppSettings)
                : sectionId === 'docTemplates' && Array.isArray(payload)
                ? sanitizeDocTemplatesForCloud(payload as DocumentTemplateConfig[])
                : sectionId === 'kmRequirements' && Array.isArray(payload)
                ? sanitizeKmRequirementsForCloud(payload as KmDocumentRequirement[])
                : stripUndefined(payload);
            const incomingHash = JSON.stringify(comparablePayload);
            if (currentMeta.sectionHashes.get(sectionId) === incomingHash) return;
            currentMeta.sectionHashes.set(sectionId, incomingHash);
            currentMeta.existingSections.add(sectionId);
            currentMeta.applyingRemote = true;

            setState((prev) => {
              if (sectionId === 'settings' && !Array.isArray(payload)) {
                const incomingSettings = payload as Partial<AppSettings>;
                return {
                  ...prev,
                  settings: normalizeSettings({
                    ...prev.settings,
                    ...incomingSettings,
                    kopDinasDataUrl: incomingSettings.kopDinasDataUrl
                      ? incomingSettings.kopDinasDataUrl
                      : !incomingSettings.kopDinasFileName
                      ? undefined
                      : prev.settings.kopDinasDataUrl,
                    logoAplikasiDataUrl: incomingSettings.logoAplikasiDataUrl
                      ? incomingSettings.logoAplikasiDataUrl
                      : !incomingSettings.logoAplikasiFileName
                      ? undefined
                      : prev.settings.logoAplikasiDataUrl,
                  }),
                };
              }
              if (sectionId === 'rolePermissions' && !Array.isArray(payload)) {
                return {
                  ...prev,
                  rolePermissions: normalizeRolePermissions(payload as RolePermissionMap),
                };
              }
              if (Array.isArray(payload)) {
                if (sectionId === 'masterPenanggungJawab') {
                  return {
                    ...prev,
                    masterPenanggungJawab: normalizePenanggungJawabOrder(
                      ensureCanonicalPenanggungJawab(
                        payload as MasterPenanggungJawab[],
                        INITIAL_MASTER_PENANGGUNG_JAWAB
                      )
                    ),
                  };
                }
                if (sectionId === 'masterPegawai') {
                  const incomingPegawai = payload as MasterPegawai[];
                  return {
                    ...prev,
                    masterPegawai: incomingPegawai,
                    userProfiles: syncUserProfilesFromPegawai(prev.userProfiles, incomingPegawai, {
                      activeUserId: prev.activeUserId,
                      fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
                    }).next,
                  };
                }
                if (sectionId === 'userProfiles') {
                  return {
                    ...prev,
                    userProfiles: syncUserProfilesFromPegawai(
                      normalizeUserProfiles(payload as UserProfile[]),
                      prev.masterPegawai,
                      {
                        activeUserId: prev.activeUserId,
                        fallbackAdmin: USER_PROFILES.find((u) => u.role === 'Admin'),
                      }
                    ).next,
                  };
                }
                if (sectionId === 'docTemplates') {
                  const prevMap = new Map(prev.docTemplates.map((t) => [t.index, t]));
                  const merged = normalizeDocTemplates(payload as DocumentTemplateConfig[]).map(
                    (tpl) => {
                      const prevTpl = prevMap.get(tpl.index);
                      return {
                        ...tpl,
                        customFileDataUrl: tpl.customFileDataUrl
                          ? tpl.customFileDataUrl
                          : !tpl.customFileName
                          ? undefined
                          : prevTpl?.customFileDataUrl,
                      };
                    }
                  );
                  return {
                    ...prev,
                    docTemplates: merged,
                  };
                }
                if (sectionId === 'kmRequirements') {
                  const prevMap = new Map(prev.kmRequirements.map((r) => [r.id, r]));
                  const merged = (payload as KmDocumentRequirement[]).map((req) => {
                    const prevReq = prevMap.get(req.id);
                    return {
                      ...req,
                      sampleTemplateDataUrl: req.sampleTemplateDataUrl
                        ? req.sampleTemplateDataUrl
                        : !req.sampleTemplateFileName
                        ? undefined
                        : prevReq?.sampleTemplateDataUrl,
                    };
                  });
                  return {
                    ...prev,
                    kmRequirements: merged,
                  };
                }
                return {
                  ...prev,
                  [sectionId as ListSectionId]: payload,
                };
              }
              return prev;
            });

            setTimeout(() => {
              cloudMetaRef.current.applyingRemote = false;
            }, 0);
            setCloudLastSyncedAt(new Date().toISOString());
          },
          onOpdChunksUpdate: (items, chunkHashes, chunkCount, chunkIndices) => {
            const currentMeta = cloudMetaRef.current;
            if (currentMeta.uid !== uid || !currentMeta.hydrated) return;
            currentMeta.existingOpdChunkIndices = new Set<number>(chunkIndices);
            let changed = chunkCount !== currentMeta.opdChunkCount;
            if (!changed) {
              chunkHashes.forEach((hash, idx) => {
                if (currentMeta.opdChunkHashes.get(idx) !== hash) changed = true;
              });
            }
            if (!changed) return;
            currentMeta.opdChunkHashes = chunkHashes;
            currentMeta.opdChunkCount = chunkCount;
            currentMeta.applyingRemote = true;
            setState((prev) => ({
              ...prev,
              masterOpd: items.map((o) => normalizeMasterOpd(o)),
            }));
            setTimeout(() => {
              cloudMetaRef.current.applyingRemote = false;
            }, 0);
            setCloudLastSyncedAt(new Date().toISOString());
          },
          onAssetsUpdate: (assets, assetChunkCounts, assetChunkIds) => {
            const currentMeta = cloudMetaRef.current;
            if (currentMeta.uid !== uid || !currentMeta.hydrated) return;
            currentMeta.existingAssetChunkIds = new Set<string>(assetChunkIds);

            let changed = false;
            const nextFingerprints = new Map<string, string>();
            assets.forEach((dataUrl, key) => {
              const fp = computeAssetFingerprint(dataUrl);
              nextFingerprints.set(key, fp);
              if ((currentMeta.assetHashes.get(key) || '') !== fp) {
                changed = true;
              }
            });
            const previouslySyncedKeys = new Set<string>();
            currentMeta.assetHashes.forEach((oldFp, key) => {
              if (oldFp) previouslySyncedKeys.add(key);
              if (oldFp && !assets.has(key)) {
                changed = true;
              }
            });

            currentMeta.assetChunkCounts = new Map<string, number>(assetChunkCounts);
            if (!changed) return;
            currentMeta.assetHashes = nextFingerprints;
            currentMeta.applyingRemote = true;

            setState((prev) => ({
              ...prev,
              settings: {
                ...prev.settings,
                kopDinasDataUrl: assets.has(KOP_ASSET_KEY)
                  ? assets.get(KOP_ASSET_KEY)
                  : previouslySyncedKeys.has(KOP_ASSET_KEY)
                  ? undefined
                  : prev.settings.kopDinasDataUrl,
                logoAplikasiDataUrl: assets.has(LOGO_ASSET_KEY)
                  ? assets.get(LOGO_ASSET_KEY)
                  : previouslySyncedKeys.has(LOGO_ASSET_KEY)
                  ? undefined
                  : prev.settings.logoAplikasiDataUrl,
              },
              docTemplates: prev.docTemplates.map((tpl) => {
                const key = getTemplateAssetKey(tpl.index);
                return {
                  ...tpl,
                  customFileDataUrl: assets.has(key)
                    ? assets.get(key)
                    : previouslySyncedKeys.has(key)
                    ? undefined
                    : tpl.customFileDataUrl,
                };
              }),
              kmRequirements: prev.kmRequirements.map((req) => {
                const key = getKmTemplateAssetKey(req.id);
                return {
                  ...req,
                  sampleTemplateDataUrl: assets.has(key)
                    ? assets.get(key)
                    : previouslySyncedKeys.has(key)
                    ? undefined
                    : req.sampleTemplateDataUrl,
                };
              }),
            }));

            setTimeout(() => {
              cloudMetaRef.current.applyingRemote = false;
            }, 0);
            setCloudLastSyncedAt(new Date().toISOString());
          },
          onError: (err) => {
            console.error('Cloud listener error:', err);
            setCloudError('Sinkronisasi otomatis sempat terputus. Coba tekan Sinkron Sekarang.');
          },
        });
      } catch (err) {
        console.error('Cloud bootstrap error:', err);
        setCloudError('Gagal memuat data cloud. Aplikasi tetap berjalan dengan data lokal.');
      } finally {
        if (!cancelled) {
          setCloudSyncing(false);
        }
      }
    };

    void bootstrapCloud();
    return () => {
      cancelled = true;
      if (unsubscribeListeners) unsubscribeListeners();
    };
  }, [cloudAuthReady, cloudUser, pushStateToCloud]);

  // Debounced incremental save (writes ONLY dirty slices)
  useEffect(() => {
    if (!cloudAuthReady || !cloudUser) return;
    const meta = cloudMetaRef.current;
    if (meta.uid !== cloudUser.uid || !meta.hydrated || meta.applyingRemote) return;
    const timer = setTimeout(() => {
      if (cloudMetaRef.current.applyingRemote || !cloudMetaRef.current.hydrated) return;
      void pushStateToCloud(cloudUser, stateRef.current, false);
    }, 1400);
    return () => clearTimeout(timer);
  }, [state, cloudAuthReady, cloudUser, pushStateToCloud]);

  const connectCloudSync = useCallback(async (): Promise<boolean> => {
    setCloudSyncing(true);
    setCloudError(null);
    try {
      const user = await signInCloudUser();
      setCloudUser(user);
      showToast(
        `Sinkronisasi Cloud aktif untuk akun ${user.email || user.displayName}. Data otomatis tersinkron lintas perangkat.`,
        'success'
      );
      return true;
    } catch (err) {
      console.error('Cloud sign-in error:', err);
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Login Google dibatalkan atau gagal. Pastikan pop-up browser diizinkan.';
      setCloudError(message);
      showToast(message, 'danger');
      return false;
    } finally {
      setCloudSyncing(false);
    }
  }, [showToast]);

  const disconnectCloudSync = useCallback(async (): Promise<void> => {
    await logoutGoogle();
    setCloudUser(null);
    setCloudSynced(false);
    setCloudLastSyncedAt(null);
    setCloudError(null);
    setDriveUser(null);
    setDriveConnected(false);
    setDriveFiles([]);
    showToast('Keluar dari akun Sinkronisasi Cloud.', 'info');
  }, [showToast]);

  const syncNowToCloud = useCallback(async (): Promise<boolean> => {
    if (!cloudUser) {
      return connectCloudSync();
    }
    const ok = await pushStateToCloud(cloudUser, stateRef.current, true);
    if (ok) {
      showToast('Seluruh data berhasil disinkronkan ke cloud.', 'success');
    } else {
      showToast('Sinkronisasi ke cloud gagal. Periksa koneksi internet Anda.', 'danger');
    }
    return ok;
  }, [cloudUser, connectCloudSync, pushStateToCloud, showToast]);

  const refreshDriveFiles = useCallback(
    async (overrideFolderName?: string): Promise<void> => {
      const token = await getAccessToken();
      if (!token) {
        handleDriveAuthExpired();
        return;
      }
      setDriveLoading(true);
      setDriveError(null);
      try {
        let folderId = state.settings.gdriveFolderId;
        if (!folderId || overrideFolderName) {
          const folder = await findOrCreateFolder(
            token,
            overrideFolderName || state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG'
          );
          folderId = folder.id;
          setState((prev) => ({
            ...prev,
            settings: {
              ...prev.settings,
              gdriveFolderName: folder.name,
              gdriveFolderId: folder.id,
            },
          }));
        }
        const files = await listFolderFiles(token, folderId);
        setDriveFiles(files);
      } catch (err) {
        const e = err as Error & { status?: number };
        if (e.status === 401) {
          handleDriveAuthExpired();
        } else {
          setDriveError(e.message || 'Gagal memuat daftar file Google Drive.');
        }
      } finally {
        setDriveLoading(false);
      }
    },
    [handleDriveAuthExpired, state.settings.gdriveFolderId, state.settings.gdriveFolderName]
  );

  const uploadImageSettingToDrive = useCallback(
    async (kind: 'kop' | 'logo'): Promise<boolean> => {
      const dataUrl =
        kind === 'kop' ? state.settings.kopDinasDataUrl : state.settings.logoAplikasiDataUrl;
      const defaultName = kind === 'kop' ? 'KOP_DINAS_APIP.png' : 'LOGO_APLIKASI_APIP.png';
      const fileName =
        (kind === 'kop' ? state.settings.kopDinasFileName : state.settings.logoAplikasiFileName) ||
        defaultName;
      if (!dataUrl) {
        showToast('Belum ada gambar yang diunggah untuk dicadangkan.', 'info');
        return false;
      }
      const token = await getAccessToken();
      if (!token) {
        handleDriveAuthExpired();
        return false;
      }
      setDriveLoading(true);
      setDriveError(null);
      try {
        const folder = await findOrCreateFolder(
          token,
          state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG'
        );
        const { blob, mimeType } = dataUrlToBlob(dataUrl);
        await uploadBlobToDrive(token, blob, fileName, mimeType, folder.id);
        const files = await listFolderFiles(token, folder.id);
        setDriveFiles(files);
        showToast(`${fileName} berhasil disimpan ke folder Google Drive.`, 'success');
        return true;
      } catch (err) {
        const e = err as Error & { status?: number };
        if (e.status === 401) {
          handleDriveAuthExpired();
        } else {
          setDriveError(e.message || 'Gagal mengunggah gambar ke Google Drive.');
        }
        return false;
      } finally {
        setDriveLoading(false);
      }
    },
    [handleDriveAuthExpired, showToast, state.settings]
  );

  const uploadGeneratedDocToDrive = useCallback(
    async (doc: GeneratedDocument): Promise<boolean> => {
      const assignment = state.assignments.find((a) => a.id === doc.assignmentId);
      if (!assignment) {
        showToast('Data penugasan sumber tidak ditemukan.', 'danger');
        return false;
      }
      const token = await getAccessToken();
      if (!token) {
        handleDriveAuthExpired();
        showToast('Hubungkan Google Drive di Pengaturan terlebih dahulu.', 'info');
        return false;
      }
      setDriveLoading(true);
      try {
        const tpl = state.docTemplates.find((t) => t.index === doc.docTypeIndex);
        const blob = await generateAndDownloadDocx(
          assignment,
          doc.docTypeName,
          doc.fileName,
          state.settings,
          tpl,
          {
            masterPegawai: state.masterPegawai,
            masterPenanggungJawab: state.masterPenanggungJawab,
            reviewMode: assignment.modeReviewSheet,
          }
        );
        const folder = await findOrCreateFolder(
          token,
          state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG'
        );
        await uploadBlobToDrive(
          token,
          blob,
          doc.fileName,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          folder.id
        );
        const files = await listFolderFiles(token, folder.id);
        setDriveFiles(files);
        showToast(`${doc.fileName} berhasil diunggah ke Google Drive.`, 'success');
        return true;
      } catch (err) {
        const e = err as Error & { status?: number };
        if (e.status === 401) {
          handleDriveAuthExpired();
        } else {
          showToast(e.message || 'Gagal mengunggah dokumen ke Google Drive.', 'danger');
        }
        return false;
      } finally {
        setDriveLoading(false);
      }
    },
    [
      handleDriveAuthExpired,
      showToast,
      state.assignments,
      state.docTemplates,
      state.masterPegawai,
      state.masterPenanggungJawab,
      state.settings,
    ]
  );

  const backupAllDataToDrive = useCallback(async (): Promise<boolean> => {
    const token = await getAccessToken();
    if (!token) {
      handleDriveAuthExpired();
      showToast('Hubungkan Google Drive terlebih dahulu untuk backup online.', 'info');
      return false;
    }
    setDriveLoading(true);
    setDriveError(null);
    try {
      const payload = buildFullBackupPayload();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const fileName = makeBackupFileName();
      const folder = await findOrCreateFolder(
        token,
        state.settings.gdriveFolderName || 'PENUGASAN_APIP_SUMEDANG'
      );
      await uploadBlobToDrive(token, blob, fileName, 'application/json', folder.id);
      const files = await listFolderFiles(token, folder.id);
      setDriveFiles(files);
      showToast(`Backup keseluruhan berhasil disimpan ke Google Drive (${fileName}).`, 'success');
      return true;
    } catch (err) {
      const e = err as Error & { status?: number };
      if (e.status === 401) {
        handleDriveAuthExpired();
      } else {
        setDriveError(e.message || 'Gagal mengunggah backup ke Google Drive.');
        showToast(e.message || 'Gagal mengunggah backup ke Google Drive.', 'danger');
      }
      return false;
    } finally {
      setDriveLoading(false);
    }
  }, [buildFullBackupPayload, handleDriveAuthExpired, showToast, state.settings.gdriveFolderName]);

  const removeDriveFile = useCallback(
    async (fileId: string, fileName: string): Promise<boolean> => {
      const token = await getAccessToken();
      if (!token) {
        handleDriveAuthExpired();
        return false;
      }
      setDriveLoading(true);
      try {
        await deleteDriveFile(token, fileId);
        setDriveFiles((prev) => prev.filter((f) => f.id !== fileId));
        showToast(`File "${fileName}" dihapus dari Google Drive.`, 'info');
        return true;
      } catch (err) {
        const e = err as Error & { status?: number };
        if (e.status === 401) {
          handleDriveAuthExpired();
        } else {
          setDriveError(e.message || 'Gagal menghapus file di Google Drive.');
        }
        return false;
      } finally {
        setDriveLoading(false);
      }
    },
    [handleDriveAuthExpired, showToast]
  );

  const value: ApipContextValue = {
    activeRoute,
    setActiveRoute,
    selectedAssignmentId,
    setSelectedAssignmentId,
    editingAssignmentId,
    setEditingAssignmentId,
    generatorInitialTab,
    setGeneratorInitialTab,
    masterDokumenInitialTab,
    setMasterDokumenInitialTab,
    tahunAnggaran: state.tahunAnggaran,
    setTahunAnggaran,
    activeUser,
    userProfiles: state.userProfiles,
    rolePermissions: state.rolePermissions,
    auditLogs: state.auditLogs,
    docTemplates: state.docTemplates,
    updateDocTemplate,
    resetDocTemplates,
    hasPermission,
    canAccessRoute,
    isAuthenticated,
    loginAsUser,
    logoutToLanding,
    switchUser,
    updateRolePermissions,
    resetRolePermissions,
    addUserProfile,
    updateUserProfile,
    resetUserPassword,
    deleteUserProfile,
    syncUsersWithPegawai,
    addAuditLog,
    assignments: state.assignments,
    documents: state.documents,
    pkptItems: state.pkptItems,
    addPkptItem,
    updatePkptItem,
    deletePkptItem,
    importPkptItems,
    ranwasItems: state.ranwasItems,
    addRanwasItem,
    updateRanwasItem,
    deleteRanwasItem,
    convertRanwasToAssignment,
    kmRequirements: state.kmRequirements,
    kmDocuments: state.kmDocuments,
    uploadKmDocument,
    submitKmReview,
    approveKmDocument,
    finalizeKmDocument,
    createKmRequirement,
    updateKmRequirement,
    toggleKmRequirementActive,
    deleteKmRequirement,
    masterOpd: state.masterOpd,
    masterPegawai: state.masterPegawai,
    masterJenisPengawasan: state.masterJenisPengawasan,
    masterPenanggungJawab: state.masterPenanggungJawab,
    masterJabatan: state.masterJabatan,
    masterPangkat: state.masterPangkat,
    settings: state.settings,
    notifications: state.notifications,
    unreadCount,
    toast,
    showToast,
    clearToast,
    markNotificationRead,
    markAllNotificationsRead,
    createOrUpdateAssignment,
    deleteDraft,
    verifyAssignment,
    approveIrban,
    approveInspektur,
    issueNomorSp,
    updateMonitoringProgress,
    generateDocument,
    generateAllDocuments,
    generateKmDocx,
    generateAllKmDocx,
    downloadDocument,
    addMasterOpd,
    updateMasterOpd,
    importMasterOpd,
    restoreDefaultOpdCategories,
    syncMasterOpdPenanggungJawab,
    deleteMasterOpd,
    addMasterPegawai,
    updateMasterPegawai,
    importMasterPegawai,
    togglePegawaiAktif,
    deleteMasterPegawai,
    addMasterJenisPengawasan,
    updateMasterJenisPengawasan,
    importMasterJenisPengawasan,
    toggleJenisPengawasanAktif,
    deleteMasterJenisPengawasan,
    addMasterPenanggungJawab,
    updateMasterPenanggungJawab,
    togglePenanggungJawabAktif,
    deleteMasterPenanggungJawab,
    syncPenanggungJawabPejabat,
    addMasterJabatan,
    updateMasterJabatan,
    toggleJabatanAktif,
    deleteMasterJabatan,
    addMasterPangkat,
    updateMasterPangkat,
    togglePangkatAktif,
    deleteMasterPangkat,
    syncJabatanWithPegawai,
    syncPangkatWithPegawai,
    updateSettings,
    resetAllData,
    clearNonMasterData,
    theme,
    setTheme,
    toggleTheme,
    buildFullBackupPayload,
    downloadFullBackup,
    backupAllDataToDrive,
    restoreFullBackup,
    getNextNomorRegister,
    openAssignmentForEdit,
    openAssignmentInGenerator,
    openKmGenerator,
    openMasterDokumenTab,
    driveUser,
    driveConnected,
    driveLoading,
    driveFiles,
    driveError,
    connectGoogleDrive,
    disconnectGoogleDrive,
    refreshDriveFiles,
    ensureDriveFolder,
    uploadImageSettingToDrive,
    uploadGeneratedDocToDrive,
    removeDriveFile,
    cloudUser,
    cloudAuthReady,
    cloudSyncing,
    cloudSynced,
    cloudLastSyncedAt,
    cloudError,
    connectCloudSync,
    disconnectCloudSync,
    syncNowToCloud,
  };

  return <ApipContext.Provider value={value}>{children}</ApipContext.Provider>;
};

export function useApipStore(): ApipContextValue {
  const ctx = useContext(ApipContext);
  if (!ctx) throw new Error('useApipStore must be used inside ApipProvider');
  return ctx;
}
