import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import {
  initialUsers,
  initialOrganizations,
  initialEmployees,
  initialInspectionTypes,
  initialAssignments,
  initialDocumentCategories,
  initialDocumentRequirements,
  initialAssignmentDocuments,
  initialDocumentVersions,
  initialDocumentReviews,
} from '../db/seeds.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

interface ZipEntryInput {
  name: string;
  content: string | Buffer;
}

// --- Pure Node ZIP builder (CRC32 + DEFLATE) ---
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(entries: ZipEntryInput[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const rawBuf = Buffer.isBuffer(entry.content)
      ? entry.content
      : Buffer.from(entry.content, 'utf8');
    const compressedBuf = zlib.deflateRawSync(rawBuf, { level: 6 });
    const checksum = crc32(rawBuf);

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(8, 8); // DEFLATE
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressedBuf.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressedBuf);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(8, 10); // DEFLATE
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressedBuf.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressedBuf.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

function stripExcludedBlocks(source: string): string {
  return source
    .replace(
      /[ \t]*\{\/\*\s*@standalone-exclude-start\s*\*\/\}[\s\S]*?\{\/\*\s*@standalone-exclude-end\s*\*\/\}[ \t]*\n?/g,
      ''
    )
    .replace(
      /[ \t]*\/\/\s*@standalone-exclude-start[\s\S]*?\/\/\s*@standalone-exclude-end[ \t]*\n?/g,
      ''
    );
}

function transformFrontendComponent(relPath: string): string {
  let content = fs.readFileSync(path.resolve(ROOT_DIR, relPath), 'utf8');
  content = stripExcludedBlocks(content);
  content = content
    .replace(/from\s+['"]\.\.\/\.\.\/types\/index\.ts['"]/g, "from './types.ts'")
    .replace(/from\s+['"]\.\.\/\.\.\/lib\/api\.ts['"]/g, "from './documentsApi.ts'")
    .replace(/from\s+['"]\.\.\/\.\.\/context\/AuthContext\.tsx['"]/g, "from './KmContext.tsx'")
    .replace(/from\s+['"]\.\.\/\.\.\/context\/ToastContext\.tsx['"]/g, "from './KmContext.tsx'");
  return content;
}

function transformDocumentControlCenter(): string {
  let content = transformFrontendComponent('src/components/documents/DocumentControlCenter.tsx');

  // Remove unused Package icon import if excluded block removed its only usage
  content = content.replace(/^[ \t]*Package,\n/m, '');

  // Import DocumentRequirementsManager for full standalone quality-control settings tab
  content = content.replace(
    "import { ReviewQueueView } from './ReviewQueueView.tsx';",
    "import { ReviewQueueView } from './ReviewQueueView.tsx';\nimport { DocumentRequirementsManager } from './DocumentRequirementsManager.tsx';"
  );

  // Add 'requirements' tab option
  content = content.replace(
    "const [activeTab, setActiveTab] = useState<'control' | 'queue'>('control');",
    "const [activeTab, setActiveTab] = useState<'control' | 'queue' | 'requirements'>('control');"
  );

  // Rebrand standalone header as Kendali Mutu (KM) Pengawasan
  content = content.replace(
    '<span>Document Control Center</span>',
    '<span>Kendali Mutu (KM) Pengawasan</span>'
  );
  content = content.replace(
    '<span className="font-semibold text-blue-600 uppercase tracking-wide">Kendali Mutu</span>',
    '<span className="font-semibold text-blue-600 uppercase tracking-wide">Modul Mandiri</span>'
  );
  content = content.replace(
    '<span>Kendali Dokumen Penugasan</span>',
    '<span>Kendali Mutu Dokumen Penugasan</span>'
  );

  // Add Master Persyaratan tab button and view
  content = content.replace(
    `        </button>

      </div>`,
    `        </button>

        <button
          onClick={() => setActiveTab('requirements')}
          className={\`pb-3 flex items-center gap-2 border-b-2 font-semibold transition-all \${
            activeTab === 'requirements'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }\`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Master Persyaratan Dokumen</span>
        </button>
      </div>`
  );

  content = content.replace(
    `      {activeTab === 'queue' && (`,
    `      {activeTab === 'requirements' && <DocumentRequirementsManager />}

      {activeTab === 'queue' && (`
  );

  // Use safe fallback if selectedAssignmentId isn't present in assignments list
  content = content.replace(
    "initialAssignmentId || 'asg-01'",
    "initialAssignmentId || ''"
  );

  // Add safe confirmation state replacement for window.confirm so it's iframe-friendly
  content = content.replace(
    `    if (!window.confirm(\`Yakin menetapkan dokumen "\${doc.title}" sebagai FINAL? Dokumen ini akan dikunci dan diarsipkan.\`)) {
      return;
    }`,
    `    // Konfirmasi langsung menetapkan status FINAL`
  );

  return content;
}

function transformUploadDocumentModal(): string {
  let content = transformFrontendComponent('src/components/documents/UploadDocumentModal.tsx');
  content = content.replace(
    "import { useAuth } from './KmContext.tsx';",
    "import { useAuth } from './KmContext.tsx';\nimport { documentsApi } from './documentsApi.ts';"
  );

  content = content.replace(
    /const res = await fetch\(`\/api\/documents\/assignment\/\$\{assignmentId\}\/upload`, \{[\s\S]*?\n\s*const data = await res\.json\(\);/,
    `const data = await documentsApi.uploadAssignmentDocument(assignmentId, {
        requirement_id: requirement.id,
        document_number: documentNumber,
        document_date: documentDate,
        title: title || requirement.document_name,
        description: description || requirement.description,
        file_name: fileName,
        file_url: fileUrl,
        file_size: fileSize,
        mime_type: mimeType,
        change_notes:
          changeNotes ||
          (isRevision ? 'Revisi dokumen sesuai catatan reviewer' : 'Unggahan berkas awal'),
      });`
  );

  return content;
}

function transformReviewDocumentModal(): string {
  let content = transformFrontendComponent('src/components/documents/ReviewDocumentModal.tsx');
  content = content.replace(
    "import { useAuth } from './KmContext.tsx';",
    "import { useAuth } from './KmContext.tsx';\nimport { documentsApi } from './documentsApi.ts';"
  );

  content = content.replace(
    /const res = await fetch\(`\/api\/documents\/\$\{document\.id\}\/review`, \{[\s\S]*?\n\s*const data = await res\.json\(\);/,
    `const data = await documentsApi.submitDocumentReview(document.id, {
        review_status: reviewStatus,
        review_notes: reviewNotes,
        recommendation: recommendation || undefined,
      });`
  );

  return content;
}

function transformVersionHistoryModal(): string {
  let content = transformFrontendComponent('src/components/documents/VersionHistoryModal.tsx');
  // Avoid window.alert in standalone module
  content = content.replace(
    "window.alert(`Mengunduh berkas ${ver.file_name} (${(ver.file_size / 1024).toFixed(1)} KB)`);",
    "// Pratinjau atau sambungkan ke URL berkas penyimpanan aplikasi Anda"
  );
  return content;
}

function buildStandaloneTypesFile(): string {
  return `export type UserRole =
  | 'ADMIN'
  | 'INSPEKTUR'
  | 'IRBAN'
  | 'DALMU'
  | 'DALNIS'
  | 'KETUA_TIM'
  | 'ANGGOTA'
  | 'REVIEWER'
  | 'VIEWER';

export interface User {
  id: string;
  username: string;
  name: string;
  email: string;
  role: UserRole;
  employee_id?: string;
  avatar?: string;
  nip?: string;
  position_title?: string;
}

export type OrganizationType =
  | 'SEKRETARIAT'
  | 'INSPEKTORAT'
  | 'DINAS'
  | 'BADAN'
  | 'RSUD'
  | 'KECAMATAN'
  | 'DESA'
  | 'BUMD';

export interface Organization {
  id: string;
  code: string;
  name: string;
  type: OrganizationType;
  head_name: string;
  head_nip: string;
  address: string;
  phone: string;
  email: string;
  created_at: string;
}

export interface Employee {
  id: string;
  nip: string;
  nama: string;
  gelar_depan?: string;
  gelar_belakang?: string;
  pangkat: string;
  golongan: string;
  jabatan: string;
  unit_kerja: string;
  jenis_pegawai: string;
  email: string;
  phone: string;
  status: string;
}

export interface InspectionType {
  id: string;
  code: string;
  name: string;
  category: string;
  default_days: number;
  description: string;
}

export type AssignmentStatus =
  | 'DRAFT'
  | 'DIRENCANAKAN'
  | 'BERJALAN'
  | 'PERLU_PERBAIKAN'
  | 'SELESAI'
  | 'TERLAMBAT'
  | 'DITUTUP';

export type TeamRoleCode = 'DALMU' | 'DALNIS' | 'KETUA_TIM' | 'ANGGOTA' | 'P2UPD' | 'REVIEWER';

export interface AssignmentMember {
  id?: string;
  assignment_id?: string;
  employee_id: string;
  role_code: TeamRoleCode;
  mandate_hours: number;
  notes?: string;
  employee_name?: string;
  employee_nip?: string;
  employee_jabatan?: string;
  employee_pangkat?: string;
  employee_golongan?: string;
}

export interface Assignment {
  id: string;
  assignment_number: string;
  assignment_code: string;
  inspection_program_id: string;
  inspection_plan_id?: string;
  inspection_type_id: string;
  organization_id: string;
  organization_ids?: string[];
  is_all_organizations?: boolean;
  title: string;
  object_name: string;
  objective: string;
  scope: string;
  start_date: string;
  end_date: string;
  actual_start_date?: string;
  actual_end_date?: string;
  budget: number;
  allocated_days: number;
  status: AssignmentStatus;
  progress_percentage: number;
  priority: 'TINGGI' | 'SEDANG' | 'RENDAH';
  risk_level: 'TINGGI' | 'SEDANG' | 'RENDAH';
  assignment_letter_number: string;
  assignment_letter_date: string;
  report_number?: string;
  report_date?: string;
  members: AssignmentMember[];
  organization_name?: string;
  inspection_type_name?: string;
  program_title?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export type DocumentStage = 'PERENCANAAN' | 'PELAKSANAAN' | 'PELAPORAN';

export type DocumentStatus =
  | 'BELUM_ADA'
  | 'DRAFT'
  | 'DIUPLOAD'
  | 'DIREVIEW'
  | 'PERLU_PERBAIKAN'
  | 'REVISI'
  | 'REVIEW_ULANG'
  | 'DISETUJUI'
  | 'FINAL';

export type ReviewStatus = 'DISETUJUI' | 'PERLU_PERBAIKAN' | 'TIDAK_SESUAI' | 'REVIEW_ULANG';

export interface DocumentCategory {
  id: string;
  code: string;
  name: string;
  stage: DocumentStage;
  sequence: number;
  description: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DocumentRequirement {
  id: string;
  inspection_type_id: string;
  category_id: string;
  code: string;
  document_name: string;
  description: string;
  is_mandatory: boolean;
  applies_to: string;
  sequence: number;
  requires_review: boolean;
  requires_approval: boolean;
  allowed_file_types: string[];
  max_file_size_mb: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DocumentVersion {
  id: string;
  assignment_document_id: string;
  version_number: number;
  version_label: string;
  file_name: string;
  file_url: string;
  file_size: number;
  mime_type: string;
  change_notes?: string;
  uploaded_by: string;
  uploader_name?: string;
  uploaded_at: string;
  is_current: boolean;
  created_at: string;
}

export interface DocumentReview {
  id: string;
  assignment_document_id: string;
  version_id: string;
  reviewer_id: string;
  reviewer_name: string;
  reviewer_role: string;
  review_date: string;
  review_status: ReviewStatus;
  review_notes: string;
  recommendation?: string;
  created_at: string;
}

export interface AssignmentDocument {
  id: string;
  assignment_id: string;
  requirement_id: string;
  document_number?: string;
  document_date?: string;
  title: string;
  description?: string;
  file_name?: string;
  file_url?: string;
  file_size?: number;
  mime_type?: string;
  status: DocumentStatus;
  current_version: number;
  uploaded_by?: string;
  uploader_name?: string;
  uploaded_at?: string;
  reviewed_by?: string;
  reviewer_name?: string;
  reviewed_at?: string;
  review_notes?: string;
  approved_by?: string;
  approver_name?: string;
  approved_at?: string;
  final_at?: string;
  created_at: string;
  updated_at: string;
  requirement?: DocumentRequirement;
  category?: DocumentCategory;
  versions?: DocumentVersion[];
  reviews?: DocumentReview[];
}

export interface DocumentKPI {
  totalRequired: number;
  mandatoryRequired: number;
  mandatoryAvailable: number;
  mandatoryFinal: number;
  needsRevisionCount: number;
  notYetAvailableCount: number;
  reviewQueueCount: number;
  finalCount: number;
  completenessRate: number;
  availabilityRate: number;
  statusCategory: 'LENGKAP' | 'HAMPIR_LENGKAP' | 'BELUM_LENGKAP' | 'KRITIS';
}

export interface AuditLog {
  id: string;
  user_id: string;
  user_name: string;
  user_role: string;
  action: string;
  module: string;
  record_id: string;
  record_title?: string;
  old_data?: any;
  new_data?: any;
  notes?: string;
  timestamp: string;
}

export interface SystemNotification {
  id: string;
  title: string;
  message: string;
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
  target_roles: UserRole[];
  read: boolean;
  timestamp: string;
}
`;
}

function buildStandaloneContextFile(): string {
  return `import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User, UserRole } from './types.ts';
import { documentsApi, setDocumentsApiConfig } from './documentsApi.ts';

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

interface KmAuthContextValue {
  user: User | null;
  role: UserRole;
  personas: User[];
  switchRole: (role: UserRole) => void;
  hasPermission: (action: string) => boolean;
}

interface KmToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const DEFAULT_ADMIN: User = {
  id: 'usr-8',
  username: 'admin',
  name: 'Administrator Kendali Mutu',
  email: 'admin@instansi.go.id',
  role: 'ADMIN',
  nip: '198501152010011001',
  position_title: 'Administrator Kendali Mutu (KM) Pengawasan',
};

const KmAuthContext = createContext<KmAuthContextValue | null>(null);
const KmToastContext = createContext<KmToastContextValue | null>(null);

export interface KmProviderProps {
  children: React.ReactNode;
  /** Opsional: sambungkan user yang sedang login dari aplikasi utama Anda */
  externalUser?: User | null;
  /** Opsional: base URL backend, default '' (same origin) */
  apiBaseUrl?: string;
  /** Opsional: tampilkan switcher peran demo untuk pengujian RBAC di header modul */
  showRoleSwitcher?: boolean;
  /** Opsional: sambungkan handler toast milik aplikasi utama Anda */
  externalShowToast?: (message: string, type?: ToastType) => void;
}

export function checkKmPermission(role: UserRole, action: string): boolean {
  if (role === 'ADMIN') return true;
  switch (action) {
    case 'create_program':
    case 'manage_requirements':
      return ['INSPEKTUR', 'IRBAN'].includes(role);
    case 'approve_program':
    case 'approve_document':
      return ['INSPEKTUR', 'IRBAN', 'DALMU', 'DALNIS'].includes(role);
    case 'review_assignment':
    case 'review_document':
      return ['INSPEKTUR', 'IRBAN', 'DALMU', 'DALNIS', 'REVIEWER', 'KETUA_TIM'].includes(role);
    case 'upload_document':
      return ['INSPEKTUR', 'IRBAN', 'DALMU', 'DALNIS', 'KETUA_TIM', 'ANGGOTA'].includes(role);
    default:
      return false;
  }
}

export const KmProvider: React.FC<KmProviderProps> = ({
  children,
  externalUser,
  apiBaseUrl = '',
  showRoleSwitcher = true,
  externalShowToast,
}) => {
  const [personas, setPersonas] = useState<User[]>([DEFAULT_ADMIN]);
  const [activeUser, setActiveUser] = useState<User>(externalUser || DEFAULT_ADMIN);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    setDocumentsApiConfig({
      baseUrl: apiBaseUrl,
      userId: (externalUser || activeUser)?.id,
      userRole: (externalUser || activeUser)?.role,
    });
  }, [apiBaseUrl, externalUser, activeUser]);

  useEffect(() => {
    if (externalUser) {
      setActiveUser(externalUser);
    }
  }, [externalUser]);

  useEffect(() => {
    documentsApi
      .getPersonas()
      .then((res) => {
        if (Array.isArray(res.personas) && res.personas.length > 0) {
          setPersonas(res.personas);
          if (!externalUser) {
            const adminOrFirst =
              res.personas.find((u) => u.role === 'ADMIN') || res.personas[0];
            setActiveUser(adminOrFirst);
          }
        }
      })
      .catch(() => {
        // Fallback ke user default jika endpoint personas tidak tersedia
      });
  }, [externalUser]);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info') => {
      if (externalShowToast) {
        externalShowToast(message, type);
        return;
      }
      const id = \`toast-\${Date.now()}-\${Math.random().toString(36).slice(2, 6)}\`;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    [externalShowToast]
  );

  const switchRole = useCallback(
    (newRole: UserRole) => {
      const matched = personas.find((p) => p.role === newRole);
      if (matched) {
        setActiveUser(matched);
      } else {
        setActiveUser((prev) => ({ ...prev, role: newRole }));
      }
    },
    [personas]
  );

  const currentUser = externalUser || activeUser;

  const hasPermission = useCallback(
    (action: string) => {
      if (!currentUser) return false;
      return checkKmPermission(currentUser.role, action);
    },
    [currentUser]
  );

  return (
    <KmAuthContext.Provider
      value={{
        user: currentUser,
        role: currentUser.role,
        personas,
        switchRole,
        hasPermission,
      }}
    >
      <KmToastContext.Provider value={{ showToast }}>
        {!externalUser && showRoleSwitcher && personas.length > 1 && (
          <div className="bg-slate-900 text-white px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-semibold text-slate-200">
              Kendali Mutu (KM) Pengawasan (Mandiri) &mdash; {currentUser.name} ({currentUser.role})
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Peran Aktif:</span>
              <select
                value={currentUser.role}
                onChange={(e) => switchRole(e.target.value as UserRole)}
                className="bg-slate-800 border border-slate-700 text-white rounded-md px-2 py-1 text-xs"
              >
                {personas.map((p) => (
                  <option key={p.id} value={p.role}>
                    {p.role} &mdash; {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {children}

        {!externalShowToast && toasts.length > 0 && (
          <div className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm">
            {toasts.map((t) => {
              const colorClass =
                t.type === 'success'
                  ? 'bg-emerald-600 text-white'
                  : t.type === 'error'
                  ? 'bg-rose-600 text-white'
                  : t.type === 'warning'
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-900 text-white';
              return (
                <div
                  key={t.id}
                  className={\`\${colorClass} px-4 py-2.5 rounded-xl shadow-lg text-xs font-medium\`}
                >
                  {t.message}
                </div>
              );
            })}
          </div>
        )}
      </KmToastContext.Provider>
    </KmAuthContext.Provider>
  );
};

export function useAuth(): KmAuthContextValue {
  const ctx = useContext(KmAuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam <KmProvider>');
  }
  return ctx;
}

export function useToast(): KmToastContextValue {
  const ctx = useContext(KmToastContext);
  if (!ctx) {
    throw new Error('useToast harus digunakan di dalam <KmProvider>');
  }
  return ctx;
}
`;
}

function buildStandaloneApiFile(): string {
  return `import {
  Assignment,
  DocumentCategory,
  DocumentRequirement,
  InspectionType,
  Organization,
  User,
} from './types.ts';

let apiConfig = {
  baseUrl: '',
  userId: 'usr-8',
  userRole: 'ADMIN',
};

export function setDocumentsApiConfig(cfg: Partial<typeof apiConfig>) {
  apiConfig = {
    ...apiConfig,
    ...Object.fromEntries(Object.entries(cfg).filter(([, v]) => v !== undefined)),
  };
}

class DocumentsApiClient {
  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const base = apiConfig.baseUrl.replace(/\\/$/, '');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Current-Role': apiConfig.userRole,
      'X-User-Id': apiConfig.userId,
      ...((options.headers as Record<string, string>) || {}),
    };

    const res = await fetch(\`\${base}\${path}\`, {
      ...options,
      headers,
    });

    if (!res.ok) {
      let msg = \`HTTP \${res.status}\`;
      try {
        const body = await res.json();
        msg = body.error || body.message || msg;
      } catch {
        // ignore non-json error
      }
      throw new Error(msg);
    }
    return res.json();
  }

  public getPersonas(): Promise<{ personas: User[] }> {
    return this.request('/api/documents/master/personas');
  }

  public getAssignments(): Promise<{ assignments: Assignment[] }> {
    return this.request('/api/documents/master/assignments');
  }

  public getInspectionTypes(): Promise<{ inspection_types: InspectionType[] }> {
    return this.request('/api/documents/master/inspection-types');
  }

  public getOrganizations(): Promise<{ organizations: Organization[] }> {
    return this.request('/api/documents/master/organizations');
  }

  public getDocumentCategories(): Promise<{ categories: DocumentCategory[] }> {
    return this.request('/api/documents/categories');
  }

  public getDocumentRequirements(params?: {
    category_id?: string;
    applies_to?: string;
    inspection_type_id?: string;
  }): Promise<{ requirements: DocumentRequirement[] }> {
    const q = new URLSearchParams();
    if (params?.category_id) q.set('category_id', params.category_id);
    if (params?.applies_to) q.set('applies_to', params.applies_to);
    if (params?.inspection_type_id) q.set('inspection_type_id', params.inspection_type_id);
    return this.request(\`/api/documents/requirements?\${q.toString()}\`);
  }

  public createDocumentRequirement(data: Partial<DocumentRequirement>): Promise<{ requirement: DocumentRequirement }> {
    return this.request('/api/documents/requirements', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public updateDocumentRequirement(
    id: string,
    data: Partial<DocumentRequirement>
  ): Promise<{ requirement: DocumentRequirement }> {
    return this.request(\`/api/documents/requirements/\${id}\`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  public getOverallDocumentKPI(): Promise<{ stats: any }> {
    return this.request('/api/documents/overall-kpi');
  }

  public getDocumentReviewQueue(): Promise<{ queue: any[] }> {
    return this.request('/api/documents/queue');
  }

  public getAssignmentDocuments(assignmentId: string): Promise<{
    assignment: any;
    kpi: any;
    documents: any[];
  }> {
    return this.request(\`/api/documents/assignment/\${assignmentId}\`);
  }

  public getAssignmentDocumentKPI(assignmentId: string): Promise<{ kpi: any }> {
    return this.request(\`/api/documents/assignment/\${assignmentId}/kpi\`);
  }

  public uploadAssignmentDocument(
    assignmentId: string,
    data: {
      requirement_id: string;
      document_number?: string;
      document_date?: string;
      title?: string;
      description?: string;
      file_name: string;
      file_url?: string;
      file_size?: number;
      mime_type?: string;
      change_notes?: string;
    }
  ): Promise<{
    message: string;
    document: any;
    version: any;
    kpi: any;
  }> {
    return this.request(\`/api/documents/assignment/\${assignmentId}/upload\`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public submitDocumentReview(
    documentId: string,
    data: {
      review_status: string;
      review_notes: string;
      recommendation?: string;
    }
  ): Promise<{
    message: string;
    document: any;
    review: any;
    kpi: any;
  }> {
    return this.request(\`/api/documents/\${documentId}/review\`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public approveDocument(
    documentId: string,
    notes?: string
  ): Promise<{
    message: string;
    document: any;
    kpi: any;
  }> {
    return this.request(\`/api/documents/\${documentId}/approve\`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
  }

  public finalizeDocument(documentId: string): Promise<{
    message: string;
    document: any;
    kpi: any;
  }> {
    return this.request(\`/api/documents/\${documentId}/finalize\`, {
      method: 'POST',
    });
  }
}

export const documentsApi = new DocumentsApiClient();
export const api = documentsApi;
`;
}

function buildStandaloneEntryFile(): string {
  return `import React from 'react';
import { KmProvider, KmProviderProps } from './KmContext.tsx';
import { DocumentControlCenter } from './DocumentControlCenter.tsx';

export interface KendaliMutuPengawasanModuleProps
  extends Omit<KmProviderProps, 'children'> {
  /** Opsional: ID penugasan (SPT) yang langsung dibuka */
  initialAssignmentId?: string;
  /** Opsional: dipanggil saat pengguna mengklik tombol kembali ke daftar penugasan */
  onBackToAssignments?: () => void;
}

export const KendaliMutuPengawasanModule: React.FC<KendaliMutuPengawasanModuleProps> = ({
  initialAssignmentId,
  onBackToAssignments,
  ...providerProps
}) => {
  return (
    <KmProvider {...providerProps}>
      <DocumentControlCenter
        initialAssignmentId={initialAssignmentId}
        onBackToAssignments={onBackToAssignments}
      />
    </KmProvider>
  );
};

export { DocumentControlCenter } from './DocumentControlCenter.tsx';
export { ReviewQueueView } from './ReviewQueueView.tsx';
export { DocumentRequirementsManager } from './DocumentRequirementsManager.tsx';
export { KmProvider, useAuth, useToast } from './KmContext.tsx';
export { documentsApi, setDocumentsApiConfig } from './documentsApi.ts';
export * from './types.ts';
export default KendaliMutuPengawasanModule;
`;
}

function buildStandaloneBackendAuthFile(): string {
  return `import { Request, Response, NextFunction } from 'express';
import { documentStore } from './documentStore.ts';
import { User, UserRole } from './types.ts';

declare global {
  namespace Express {
    interface Request {
      currentUser?: User;
    }
  }
}

export function documentAuthMiddleware(req: Request, _res: Response, next: NextFunction) {
  if (req.currentUser) return next();

  const roleHeader = req.headers['x-current-role'] as UserRole | undefined;
  const userIdHeader = req.headers['x-user-id'] as string | undefined;

  let user: User | undefined;
  if (userIdHeader) {
    user = documentStore.getUserById(userIdHeader);
  }
  if (!user && roleHeader) {
    user = documentStore.getUserByRole(roleHeader);
  }
  if (!user) {
    user = documentStore.getUsers()[0];
  }

  req.currentUser = user;
  next();
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.currentUser) {
      return res.status(401).json({ error: 'Tidak terotentikasi' });
    }
    if (req.currentUser.role === 'ADMIN' || allowedRoles.includes(req.currentUser.role)) {
      return next();
    }
    return res.status(403).json({
      error: \`Akses ditolak. Peran '\${req.currentUser.role}' tidak memiliki wewenang untuk tindakan ini.\`,
    });
  };
}
`;
}

function buildStandaloneMasterSeedsFile(): string {
  const leanEmployees = initialEmployees.map((e) => ({
    id: e.id,
    nip: e.nip,
    nama: e.nama,
    gelar_depan: e.gelar_depan,
    gelar_belakang: e.gelar_belakang,
    pangkat: e.pangkat,
    golongan: e.golongan,
    jabatan: e.jabatan,
    unit_kerja: e.unit_kerja,
    jenis_pegawai: e.jenis_pegawai,
    email: e.email,
    phone: e.phone,
    status: e.status,
  }));

  return `import {
  Assignment,
  Employee,
  InspectionType,
  Organization,
  User,
} from './types.ts';

export const initialUsers: User[] = ${JSON.stringify(initialUsers, null, 2)};

export const initialOrganizations: Organization[] = ${JSON.stringify(initialOrganizations, null, 2)};

export const initialEmployees: Employee[] = ${JSON.stringify(leanEmployees, null, 2)};

export const initialInspectionTypes: InspectionType[] = ${JSON.stringify(initialInspectionTypes, null, 2)};

export const initialAssignments: Assignment[] = ${JSON.stringify(initialAssignments, null, 2)};
`;
}

function buildStandaloneDocumentSeedsFile(): string {
  return `import {
  AssignmentDocument,
  DocumentCategory,
  DocumentRequirement,
  DocumentReview,
  DocumentVersion,
} from './types.ts';

export const initialDocumentCategories: DocumentCategory[] = ${JSON.stringify(initialDocumentCategories, null, 2)};

export const initialDocumentRequirements: DocumentRequirement[] = ${JSON.stringify(initialDocumentRequirements, null, 2)};

export const initialAssignmentDocuments: AssignmentDocument[] = ${JSON.stringify(initialAssignmentDocuments, null, 2)};

export const initialDocumentVersions: DocumentVersion[] = ${JSON.stringify(initialDocumentVersions, null, 2)};

export const initialDocumentReviews: DocumentReview[] = ${JSON.stringify(initialDocumentReviews, null, 2)};
`;
}

function buildStandaloneStoreFile(): string {
  return `import fs from 'fs';
import path from 'path';
import {
  Assignment,
  AssignmentDocument,
  AuditLog,
  DocumentCategory,
  DocumentKPI,
  DocumentRequirement,
  DocumentReview,
  DocumentStatus,
  DocumentVersion,
  Employee,
  InspectionType,
  Organization,
  ReviewStatus,
  SystemNotification,
  User,
  UserRole,
} from './types.ts';
import {
  initialAssignments,
  initialEmployees,
  initialInspectionTypes,
  initialOrganizations,
  initialUsers,
} from './masterSeeds.ts';
import {
  initialAssignmentDocuments,
  initialDocumentCategories,
  initialDocumentRequirements,
  initialDocumentReviews,
  initialDocumentVersions,
} from './documentSeeds.ts';

const DB_FILE_PATH = path.resolve(process.cwd(), 'data', 'kendali_mutu_pengawasan_db.json');

interface KmDatabaseState {
  users: User[];
  organizations: Organization[];
  employees: Employee[];
  inspection_types: InspectionType[];
  assignments: Assignment[];
  document_categories: DocumentCategory[];
  document_requirements: DocumentRequirement[];
  assignment_documents: AssignmentDocument[];
  document_versions: DocumentVersion[];
  document_reviews: DocumentReview[];
  audit_logs: AuditLog[];
  notifications: SystemNotification[];
}

class StandaloneDocumentStore {
  private state: KmDatabaseState;

  constructor() {
    this.state = this.loadOrSeed();
  }

  private loadOrSeed(): KmDatabaseState {
    try {
      if (fs.existsSync(DB_FILE_PATH)) {
        const raw = fs.readFileSync(DB_FILE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as Partial<KmDatabaseState>;
        if (parsed && Array.isArray(parsed.document_requirements)) {
          return {
            users: Array.isArray(parsed.users) && parsed.users.length ? parsed.users : initialUsers,
            organizations: Array.isArray(parsed.organizations) && parsed.organizations.length ? parsed.organizations : initialOrganizations,
            employees: Array.isArray(parsed.employees) && parsed.employees.length ? parsed.employees : initialEmployees,
            inspection_types: Array.isArray(parsed.inspection_types) && parsed.inspection_types.length ? parsed.inspection_types : initialInspectionTypes,
            assignments: Array.isArray(parsed.assignments) && parsed.assignments.length ? parsed.assignments : initialAssignments,
            document_categories: Array.isArray(parsed.document_categories) && parsed.document_categories.length ? parsed.document_categories : initialDocumentCategories,
            document_requirements: parsed.document_requirements,
            assignment_documents: Array.isArray(parsed.assignment_documents) ? parsed.assignment_documents : initialAssignmentDocuments,
            document_versions: Array.isArray(parsed.document_versions) ? parsed.document_versions : initialDocumentVersions,
            document_reviews: Array.isArray(parsed.document_reviews) ? parsed.document_reviews : initialDocumentReviews,
            audit_logs: Array.isArray(parsed.audit_logs) ? parsed.audit_logs : [],
            notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          };
        }
      }
    } catch (err) {
      console.error('[KendaliMutu] Gagal memuat DB JSON, membuat seed awal:', err);
    }

    const seeded: KmDatabaseState = {
      users: initialUsers,
      organizations: initialOrganizations,
      employees: initialEmployees,
      inspection_types: initialInspectionTypes,
      assignments: initialAssignments,
      document_categories: initialDocumentCategories,
      document_requirements: initialDocumentRequirements,
      assignment_documents: initialAssignmentDocuments,
      document_versions: initialDocumentVersions,
      document_reviews: initialDocumentReviews,
      audit_logs: [],
      notifications: [],
    };
    this.saveToDisk(seeded);
    return seeded;
  }

  private saveToDisk(data: KmDatabaseState) {
    try {
      const dir = path.dirname(DB_FILE_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(DB_FILE_PATH, JSON.stringify(data, null, 2), 'utf8');
    } catch (err) {
      console.error('[KendaliMutu] Gagal menyimpan DB JSON:', err);
    }
  }

  private persist() {
    this.saveToDisk(this.state);
  }

  private logAudit(entry: Omit<AuditLog, 'id' | 'timestamp'>) {
    this.state.audit_logs.unshift({
      ...entry,
      id: \`aud-\${Date.now()}-\${Math.random().toString(36).slice(2, 6)}\`,
      timestamp: new Date().toISOString(),
    });
    if (this.state.audit_logs.length > 500) {
      this.state.audit_logs = this.state.audit_logs.slice(0, 500);
    }
    this.persist();
  }

  // --- Master Getters ---
  public getUsers() {
    return this.state.users;
  }
  public getUserById(id: string) {
    return this.state.users.find((u) => u.id === id);
  }
  public getUserByRole(role: UserRole) {
    return this.state.users.find((u) => u.role === role);
  }
  public getOrganizations() {
    return this.state.organizations;
  }
  public getOrganizationById(id: string) {
    return this.state.organizations.find((o) => o.id === id);
  }
  public getInspectionTypes() {
    return this.state.inspection_types;
  }
  public getEmployees() {
    return this.state.employees;
  }
  public getAssignments() {
    return this.state.assignments;
  }
  public getAssignmentById(id: string) {
    return this.state.assignments.find((a) => a.id === id);
  }

  // --- Hook integrasi SPT/Penugasan eksternal ---
  public setExternalAssignments(assignments: Assignment[]) {
    this.state.assignments = assignments;
    this.persist();
  }

  // --- Categories ---
  public getDocumentCategories(): DocumentCategory[] {
    return [...this.state.document_categories].sort((a, b) => a.sequence - b.sequence);
  }

  // --- Requirements ---
  public getDocumentRequirements(filter?: {
    category_id?: string;
    applies_to?: string;
    inspection_type_id?: string;
  }): DocumentRequirement[] {
    return this.state.document_requirements
      .filter((r) => {
        if (!r.is_active) return false;
        if (filter?.category_id && r.category_id !== filter.category_id) return false;
        if (filter?.applies_to && r.applies_to !== 'SEMUA' && r.applies_to !== filter.applies_to) return false;
        if (
          filter?.inspection_type_id &&
          r.inspection_type_id !== 'ALL' &&
          r.inspection_type_id !== filter.inspection_type_id
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.sequence - b.sequence);
  }

  public createDocumentRequirement(data: Partial<DocumentRequirement>, actor?: User): DocumentRequirement {
    const newReq: DocumentRequirement = {
      id: \`req-\${Date.now()}\`,
      inspection_type_id: data.inspection_type_id || 'ALL',
      category_id: data.category_id || 'cat-pelaksanaan',
      code: data.code || \`DOC-\${Date.now()}\`,
      document_name: data.document_name || 'Dokumen Pengawasan',
      description: data.description || '',
      is_mandatory: data.is_mandatory ?? true,
      applies_to: data.applies_to || 'SEMUA',
      sequence: data.sequence || this.state.document_requirements.length + 1,
      requires_review: data.requires_review ?? true,
      requires_approval: data.requires_approval ?? true,
      allowed_file_types: data.allowed_file_types || ['PDF', 'DOCX'],
      max_file_size_mb: data.max_file_size_mb || 20,
      is_active: data.is_active ?? true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    this.state.document_requirements.push(newReq);
    this.persist();
    if (actor) {
      this.logAudit({
        user_id: actor.id,
        user_name: actor.name,
        user_role: actor.role,
        action: 'CREATE',
        module: 'KENDALI_MUTU',
        record_id: newReq.id,
        record_title: newReq.document_name,
        new_data: newReq,
        notes: \`Menambahkan persyaratan dokumen pengawasan: \${newReq.document_name}\`,
      });
    }
    return newReq;
  }

  public updateDocumentRequirement(
    id: string,
    data: Partial<DocumentRequirement>,
    actor?: User
  ): DocumentRequirement | null {
    const req = this.state.document_requirements.find((r) => r.id === id);
    if (!req) return null;
    const oldData = { ...req };
    Object.assign(req, data, { updated_at: new Date().toISOString() });
    this.persist();
    if (actor) {
      this.logAudit({
        user_id: actor.id,
        user_name: actor.name,
        user_role: actor.role,
        action: 'UPDATE',
        module: 'KENDALI_MUTU',
        record_id: req.id,
        record_title: req.document_name,
        old_data: oldData,
        new_data: req,
        notes: \`Memperbarui persyaratan dokumen: \${req.document_name}\`,
      });
    }
    return req;
  }

  // --- Assignment Documents ---
  public getAssignmentDocuments(assignmentId: string): AssignmentDocument[] {
    const assignment = this.state.assignments.find((a) => a.id === assignmentId);
    if (!assignment) return [];

    const it = this.state.inspection_types.find((t) => t.id === assignment.inspection_type_id);
    const applicableRequirements = this.state.document_requirements.filter((r) => {
      if (!r.is_active) return false;
      if (r.inspection_type_id !== 'ALL' && r.inspection_type_id !== assignment.inspection_type_id) return false;
      if (r.applies_to !== 'SEMUA' && it && r.applies_to !== it.category) return false;
      return true;
    });

    let hasNew = false;
    for (const req of applicableRequirements) {
      const existing = this.state.assignment_documents.find(
        (d) => d.assignment_id === assignmentId && d.requirement_id === req.id
      );
      if (!existing) {
        const placeholder: AssignmentDocument = {
          id: \`doc-\${assignmentId}-\${req.id}\`,
          assignment_id: assignmentId,
          requirement_id: req.id,
          title: req.document_name,
          description: req.description,
          status: 'BELUM_ADA',
          current_version: 0,
          created_at: assignment.created_at || new Date().toISOString(),
          updated_at: assignment.created_at || new Date().toISOString(),
        };
        this.state.assignment_documents.push(placeholder);
        hasNew = true;
      }
    }
    if (hasNew) this.persist();

    const docs = this.state.assignment_documents.filter((d) => d.assignment_id === assignmentId);
    return docs
      .map((doc) => {
        const req = this.state.document_requirements.find((r) => r.id === doc.requirement_id);
        const cat = req ? this.state.document_categories.find((c) => c.id === req.category_id) : undefined;
        const versions = this.state.document_versions
          .filter((v) => v.assignment_document_id === doc.id)
          .sort((a, b) => b.version_number - a.version_number);
        const reviews = this.state.document_reviews
          .filter((rv) => rv.assignment_document_id === doc.id)
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

        return {
          ...doc,
          requirement: req,
          category: cat,
          versions,
          reviews,
        };
      })
      .sort((a, b) => {
        const catSeqA = a.category?.sequence || 99;
        const catSeqB = b.category?.sequence || 99;
        if (catSeqA !== catSeqB) return catSeqA - catSeqB;
        const reqSeqA = a.requirement?.sequence || 99;
        const reqSeqB = b.requirement?.sequence || 99;
        return reqSeqA - reqSeqB;
      });
  }

  public calculateDocumentKPI(assignmentId: string): DocumentKPI {
    const docs = this.getAssignmentDocuments(assignmentId);
    const totalRequired = docs.length;
    const mandatoryDocs = docs.filter((d) => d.requirement?.is_mandatory);
    const mandatoryRequired = mandatoryDocs.length;
    const mandatoryAvailable = mandatoryDocs.filter((d) => d.status !== 'BELUM_ADA').length;
    const mandatoryFinal = mandatoryDocs.filter((d) => d.status === 'FINAL').length;
    const needsRevisionCount = docs.filter((d) => d.status === 'PERLU_PERBAIKAN').length;
    const notYetAvailableCount = mandatoryDocs.filter((d) => d.status === 'BELUM_ADA').length;
    const reviewQueueCount = docs.filter((d) => ['DIUPLOAD', 'DIREVIEW', 'REVIEW_ULANG'].includes(d.status)).length;
    const finalCount = docs.filter((d) => d.status === 'FINAL').length;

    const completenessRate = mandatoryRequired > 0 ? Math.round((mandatoryFinal / mandatoryRequired) * 100) : 100;
    const availabilityRate = mandatoryRequired > 0 ? Math.round((mandatoryAvailable / mandatoryRequired) * 100) : 100;

    let statusCategory: DocumentKPI['statusCategory'] = 'KRITIS';
    if (completenessRate === 100) statusCategory = 'LENGKAP';
    else if (completenessRate >= 90) statusCategory = 'HAMPIR_LENGKAP';
    else if (completenessRate >= 70) statusCategory = 'BELUM_LENGKAP';

    return {
      totalRequired,
      mandatoryRequired,
      mandatoryAvailable,
      mandatoryFinal,
      needsRevisionCount,
      notYetAvailableCount,
      reviewQueueCount,
      finalCount,
      completenessRate,
      availabilityRate,
      statusCategory,
    };
  }

  // --- Upload / Create New Version ---
  public uploadAssignmentDocument(
    assignmentId: string,
    requirementId: string,
    data: {
      document_number?: string;
      document_date?: string;
      title?: string;
      description?: string;
      file_name: string;
      file_url?: string;
      file_size?: number;
      mime_type?: string;
      change_notes?: string;
    },
    actor: User
  ): { document: AssignmentDocument; version: DocumentVersion } {
    let doc = this.state.assignment_documents.find(
      (d) => d.assignment_id === assignmentId && d.requirement_id === requirementId
    );
    const now = new Date().toISOString();
    const req = this.state.document_requirements.find((r) => r.id === requirementId);
    const isFirstUpload = !doc || doc.status === 'BELUM_ADA' || doc.current_version === 0;
    const newVersionNumber = isFirstUpload ? 1 : (doc?.current_version || 0) + 1;

    if (!doc) {
      doc = {
        id: \`doc-\${assignmentId}-\${requirementId}\`,
        assignment_id: assignmentId,
        requirement_id: requirementId,
        title: data.title || req?.document_name || 'Dokumen Pengawasan',
        description: data.description || req?.description,
        status: 'DIUPLOAD',
        current_version: newVersionNumber,
        document_number: data.document_number,
        document_date: data.document_date || now.split('T')[0],
        file_name: data.file_name,
        file_url: data.file_url || \`/api/documents/files/ver-\${Date.now()}\`,
        file_size: data.file_size || 1024000,
        mime_type: data.mime_type || 'application/pdf',
        uploaded_by: actor.id,
        uploader_name: actor.name,
        uploaded_at: now,
        created_at: now,
        updated_at: now,
      };
      this.state.assignment_documents.push(doc);
    } else {
      const nextStatus: DocumentStatus =
        doc.status === 'PERLU_PERBAIKAN' || doc.status === 'REVISI' ? 'REVIEW_ULANG' : 'DIUPLOAD';
      doc.document_number = data.document_number || doc.document_number;
      doc.document_date = data.document_date || doc.document_date;
      doc.title = data.title || doc.title;
      doc.description = data.description || doc.description;
      doc.file_name = data.file_name;
      doc.file_url = data.file_url || \`/api/documents/files/ver-\${Date.now()}\`;
      doc.file_size = data.file_size || doc.file_size || 1024000;
      doc.mime_type = data.mime_type || doc.mime_type || 'application/pdf';
      doc.status = nextStatus;
      doc.current_version = newVersionNumber;
      doc.uploaded_by = actor.id;
      doc.uploader_name = actor.name;
      doc.uploaded_at = now;
      doc.updated_at = now;
    }

    for (const v of this.state.document_versions) {
      if (v.assignment_document_id === doc.id) v.is_current = false;
    }

    const version: DocumentVersion = {
      id: \`ver-\${Date.now()}-\${Math.floor(Math.random() * 1000)}\`,
      assignment_document_id: doc.id,
      version_number: newVersionNumber,
      version_label: \`V\${newVersionNumber}\`,
      file_name: data.file_name,
      file_url: doc.file_url || '',
      file_size: doc.file_size || 1024000,
      mime_type: doc.mime_type || 'application/pdf',
      change_notes: data.change_notes || (newVersionNumber === 1 ? 'Unggahan berkas pertama' : 'Revisi pembaruan berkas'),
      uploaded_by: actor.id,
      uploader_name: actor.name,
      uploaded_at: now,
      is_current: true,
      created_at: now,
    };
    this.state.document_versions.push(version);

    this.logAudit({
      user_id: actor.id,
      user_name: actor.name,
      user_role: actor.role,
      action: newVersionNumber === 1 ? 'UPLOAD' : 'VERSION_CREATE',
      module: 'KENDALI_MUTU',
      record_id: doc.id,
      record_title: doc.title,
      new_data: { version: version.version_label, file_name: version.file_name, status: doc.status },
      notes: \`Mengunggah berkas \${doc.title} (\${version.version_label}): \${data.change_notes || 'OK'}\`,
    });

    this.state.notifications.unshift({
      id: \`notif-\${Date.now()}\`,
      title: 'Dokumen Menunggu Reviu',
      message: \`Berkas "\${doc.title}" (\${version.version_label}) telah diunggah oleh \${actor.name} dan menunggu pemeriksaan.\`,
      type: 'INFO',
      target_roles: ['DALMU', 'DALNIS', 'KETUA_TIM', 'REVIEWER', 'INSPEKTUR'],
      read: false,
      timestamp: now,
    });

    this.persist();
    return { document: doc, version };
  }

  // --- Submit Document Review ---
  public submitDocumentReview(
    documentId: string,
    data: {
      review_status: ReviewStatus;
      review_notes: string;
      recommendation?: string;
    },
    actor: User
  ): { document: AssignmentDocument; review: DocumentReview } {
    const doc = this.state.assignment_documents.find((d) => d.id === documentId);
    if (!doc) throw new Error('Dokumen penugasan tidak ditemukan');

    const currentVersion = this.state.document_versions.find(
      (v) => v.assignment_document_id === doc.id && v.is_current
    );
    const now = new Date().toISOString();
    const oldStatus = doc.status;

    let nextStatus: DocumentStatus = 'DIREVIEW';
    if (data.review_status === 'DISETUJUI') nextStatus = 'DISETUJUI';
    else if (data.review_status === 'PERLU_PERBAIKAN' || data.review_status === 'TIDAK_SESUAI') {
      nextStatus = 'PERLU_PERBAIKAN';
    } else if (data.review_status === 'REVIEW_ULANG') {
      nextStatus = 'REVIEW_ULANG';
    }

    doc.status = nextStatus;
    doc.reviewed_by = actor.id;
    doc.reviewer_name = actor.name;
    doc.reviewed_at = now;
    doc.review_notes = data.review_notes;
    doc.updated_at = now;

    const review: DocumentReview = {
      id: \`rev-\${Date.now()}\`,
      assignment_document_id: doc.id,
      version_id: currentVersion?.id || doc.id,
      reviewer_id: actor.id,
      reviewer_name: actor.name,
      reviewer_role: actor.role,
      review_date: now,
      review_status: data.review_status,
      review_notes: data.review_notes,
      recommendation: data.recommendation,
      created_at: now,
    };
    this.state.document_reviews.push(review);

    this.logAudit({
      user_id: actor.id,
      user_name: actor.name,
      user_role: actor.role,
      action: data.review_status === 'DISETUJUI' ? 'REVIEW' : 'REJECT',
      module: 'KENDALI_MUTU',
      record_id: doc.id,
      record_title: doc.title,
      old_data: { status: oldStatus },
      new_data: { status: nextStatus, review_status: data.review_status, notes: data.review_notes },
      notes: \`Reviewer \${actor.name} (\${actor.role}) menyatakan "\${data.review_status}" atas dokumen \${doc.title}\`,
    });

    this.persist();
    return { document: doc, review };
  }

  // --- Approve Document ---
  public approveDocument(documentId: string, notes: string | undefined, actor: User): AssignmentDocument {
    const doc = this.state.assignment_documents.find((d) => d.id === documentId);
    if (!doc) throw new Error('Dokumen tidak ditemukan');

    const now = new Date().toISOString();
    const oldStatus = doc.status;
    doc.status = 'DISETUJUI';
    doc.approved_by = actor.id;
    doc.approver_name = actor.name;
    doc.approved_at = now;
    doc.updated_at = now;

    this.logAudit({
      user_id: actor.id,
      user_name: actor.name,
      user_role: actor.role,
      action: 'APPROVE',
      module: 'KENDALI_MUTU',
      record_id: doc.id,
      record_title: doc.title,
      old_data: { status: oldStatus },
      new_data: { status: 'DISETUJUI', approved_by: actor.name },
      notes: \`Persetujuan formal oleh \${actor.name} (\${actor.role}): \${notes || 'Dokumen disetujui'}\`,
    });

    this.persist();
    return doc;
  }

  // --- Finalize Document ---
  public finalizeDocument(documentId: string, actor: User): AssignmentDocument {
    const doc = this.state.assignment_documents.find((d) => d.id === documentId);
    if (!doc) throw new Error('Dokumen tidak ditemukan');

    const now = new Date().toISOString();
    const oldStatus = doc.status;
    doc.status = 'FINAL';
    doc.final_at = now;
    if (!doc.approved_by) {
      doc.approved_by = actor.id;
      doc.approver_name = actor.name;
      doc.approved_at = now;
    }
    doc.updated_at = now;

    this.logAudit({
      user_id: actor.id,
      user_name: actor.name,
      user_role: actor.role,
      action: 'FINALIZE',
      module: 'KENDALI_MUTU',
      record_id: doc.id,
      record_title: doc.title,
      old_data: { status: oldStatus },
      new_data: { status: 'FINAL', final_at: now },
      notes: \`Penetapan status FINAL atas dokumen \${doc.title} oleh \${actor.name} (\${actor.role}). Dokumen terkunci.\`,
    });

    this.persist();
    return doc;
  }

  // --- Review Queue ---
  public getReviewQueue(): any[] {
    const reviewStatusList: DocumentStatus[] = ['DIUPLOAD', 'DIREVIEW', 'REVIEW_ULANG'];
    const docs = this.state.assignment_documents.filter((d) => reviewStatusList.includes(d.status));
    return docs.map((doc) => {
      const asg = this.state.assignments.find((a) => a.id === doc.assignment_id);
      const req = this.state.document_requirements.find((r) => r.id === doc.requirement_id);
      const cat = req ? this.state.document_categories.find((c) => c.id === req.category_id) : undefined;
      const versions = this.state.document_versions
        .filter((v) => v.assignment_document_id === doc.id)
        .sort((a, b) => b.version_number - a.version_number);
      const reviews = this.state.document_reviews
        .filter((rv) => rv.assignment_document_id === doc.id)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      return {
        ...doc,
        requirement: req,
        category: cat,
        versions,
        reviews,
        assignment_title: asg?.title,
        assignment_code: asg?.assignment_code,
      };
    });
  }

  // --- Overall Document Monitoring KPI ---
  public getOverallDocumentKPI() {
    const totalAssignments = this.state.assignments.length;
    let lengkapCount = 0;
    let hampirLengkapCount = 0;
    let belumLengkapCount = 0;
    let kritisCount = 0;
    let sumCompleteness = 0;
    let sumAvailability = 0;

    const stageCompleteness: Record<string, { total: number; final: number; available: number }> = {
      PERENCANAAN: { total: 0, final: 0, available: 0 },
      PELAKSANAAN: { total: 0, final: 0, available: 0 },
      PELAPORAN: { total: 0, final: 0, available: 0 },
    };
    const typeCompleteness: Record<string, { total: number; final: number }> = {};
    const opdCompleteness: Record<string, { name: string; total: number; final: number; rate: number }> = {};

    const assignmentKPIs = this.state.assignments.map((asg) => {
      const kpi = this.calculateDocumentKPI(asg.id);
      sumCompleteness += kpi.completenessRate;
      sumAvailability += kpi.availabilityRate;
      if (kpi.statusCategory === 'LENGKAP') lengkapCount++;
      else if (kpi.statusCategory === 'HAMPIR_LENGKAP') hampirLengkapCount++;
      else if (kpi.statusCategory === 'BELUM_LENGKAP') belumLengkapCount++;
      else kritisCount++;

      const docs = this.getAssignmentDocuments(asg.id);
      for (const d of docs) {
        const stage = d.category?.stage || 'PELAKSANAAN';
        if (stageCompleteness[stage]) {
          stageCompleteness[stage].total++;
          if (d.status === 'FINAL') stageCompleteness[stage].final++;
          if (d.status !== 'BELUM_ADA') stageCompleteness[stage].available++;
        }
      }

      const it = this.state.inspection_types.find((t) => t.id === asg.inspection_type_id);
      const itKey = it?.name || 'Lainnya';
      if (!typeCompleteness[itKey]) typeCompleteness[itKey] = { total: 0, final: 0 };
      typeCompleteness[itKey].total += kpi.mandatoryRequired;
      typeCompleteness[itKey].final += kpi.mandatoryFinal;

      const org = this.state.organizations.find((o) => o.id === asg.organization_id);
      const orgName = org?.name || asg.object_name;
      if (!opdCompleteness[orgName]) {
        opdCompleteness[orgName] = { name: orgName, total: 0, final: 0, rate: 0 };
      }
      opdCompleteness[orgName].total += kpi.mandatoryRequired;
      opdCompleteness[orgName].final += kpi.mandatoryFinal;

      return { assignment: asg, kpi };
    });

    Object.values(opdCompleteness).forEach((o) => {
      o.rate = o.total > 0 ? Math.round((o.final / o.total) * 100) : 0;
    });

    const averageCompleteness = totalAssignments > 0 ? Math.round(sumCompleteness / totalAssignments) : 0;
    const averageAvailability = totalAssignments > 0 ? Math.round(sumAvailability / totalAssignments) : 0;
    const pendingReviewsCount = this.state.assignment_documents.filter((d) =>
      ['DIUPLOAD', 'DIREVIEW', 'REVIEW_ULANG'].includes(d.status)
    ).length;
    const documentsNeedingRevisionCount = this.state.assignment_documents.filter(
      (d) => d.status === 'PERLU_PERBAIKAN'
    ).length;

    return {
      totalAssignments,
      lengkapCount,
      hampirLengkapCount,
      belumLengkapCount,
      kritisCount,
      averageCompleteness,
      averageAvailability,
      pendingReviewsCount,
      documentsNeedingRevisionCount,
      stageCompleteness,
      typeCompleteness,
      opdCompleteness: Object.values(opdCompleteness).slice(0, 8),
      assignmentKPIs,
    };
  }
}

export const documentStore = new StandaloneDocumentStore();
export const db = documentStore;
`;
}

function transformBackendRoutesFile(): string {
  let content = fs.readFileSync(path.resolve(ROOT_DIR, 'server/routes/documentRoutes.ts'), 'utf8');
  content = stripExcludedBlocks(content);
  content = content
    .replace(/from\s+['"]\.\.\/db\/database\.ts['"]/g, "from './documentStore.ts'")
    .replace(/from\s+['"]\.\.\/middleware\/auth\.ts['"]/g, "from './documentAuth.ts'")
    .replace(/from\s+['"]\.\.\/db\/schema\.ts['"]/g, "from './types.ts'");

  // Inject standalone master endpoints right before `// GET overall document KPI`
  const masterEndpoints = `
// Standalone master endpoints so Kendali Mutu (KM) Pengawasan works without host master routes
router.get('/master/personas', (_req, res) => {
  res.json({ personas: db.getUsers() });
});

router.get('/master/assignments', (_req, res) => {
  res.json({ assignments: db.getAssignments() });
});

router.get('/master/inspection-types', (_req, res) => {
  res.json({ inspection_types: db.getInspectionTypes() });
});

router.get('/master/organizations', (_req, res) => {
  res.json({ organizations: db.getOrganizations() });
});

// GET overall document KPI`;

  content = content.replace('// GET overall document KPI', masterEndpoints);
  return content;
}

function buildStandaloneServerExampleFile(): string {
  return `import express from 'express';
import { documentAuthMiddleware } from './documentAuth.ts';
import documentRoutes from './documentRoutes.ts';

/**
 * Contoh pemasangan Modul Kendali Mutu (KM) Pengawasan (Mandiri) pada Express Server.
 * Jalankan mandiri dengan: npx tsx backend/kendali-mutu-pengawasan/server.example.ts
 */
const app = express();
const PORT = parseInt(process.env.PORT || '3002', 10);

app.use(express.json({ limit: '15mb' }));
app.use('/api/documents', documentAuthMiddleware, documentRoutes);

app.listen(PORT, '0.0.0.0', () => {
  console.log(\`[Kendali Mutu (KM) Pengawasan Standalone] API aktif di http://localhost:\${PORT}/api/documents\`);
});
`;
}

function buildPackageJsonExample(): string {
  return JSON.stringify(
    {
      name: 'kendali-mutu-km-pengawasan-mandiri',
      version: '1.0.0',
      private: true,
      type: 'module',
      dependencies: {
        express: '^4.21.2',
        'lucide-react': '^0.546.0',
        react: '^19.0.1',
        'react-dom': '^19.0.1',
      },
      devDependencies: {
        '@types/express': '^4.17.21',
        '@types/node': '^22.14.0',
        '@types/react': '^19.3.0',
        '@types/react-dom': '^19.3.0',
        tsx: '^4.21.0',
        typescript: '^7.0.2',
      },
    },
    null,
    2
  );
}

function buildReadmeFile(): string {
  return `# Kendali Mutu (KM) Pengawasan (Versi Mandiri)

Paket ini berisi seluruh komponen **Frontend (React + TypeScript + Tailwind CSS)** dan **Backend (Express + penyimpanan JSON lokal)** untuk modul **Kendali Mutu (KM) Pengawasan** (sebelumnya *Kendali Dokumen*), mencakup:
- **Checklist Kelengkapan Dokumen** (Tahap Perencanaan, Pelaksanaan, dan Pelaporan) & KPI real-time
- **Unggah & Version Control** (V1, V2, revisi, dan catatan perubahan)
- **Antrean Reviu (Quality Control Queue)** & Lembar Kendali Reviu berjenjang
- **Persetujuan Formal & Finalisasi (Kunci Status FINAL)**
- **Riwayat Versi & Audit Trail Dokumen**
- **Master Persyaratan Dokumen** (tambah/ubah template dokumen wajib per jenis pengawasan)
- **Pratinjau Dokumen** siap cetak

Seluruh impor internal sudah dibuat mandiri agar dapat langsung diunggah/dipasang ke aplikasi lain tanpa bergantung pada file internal SIKAWAN.

---

## Isi Paket

- \`frontend/kendali-mutu-pengawasan/\`
  - \`index.tsx\` — Komponen siap pakai \`<KendaliMutuPengawasanModule />\`
  - \`DocumentControlCenter.tsx\` — Halaman utama **Kendali Mutu (KM) Pengawasan**
  - \`ReviewQueueView.tsx\` — Antrean Reviu Dokumen (Quality Control Queue)
  - \`DocumentRequirementsManager.tsx\` — Manajemen Master Persyaratan Dokumen
  - \`UploadDocumentModal.tsx\` — Modal unggah & revisi versi dokumen
  - \`ReviewDocumentModal.tsx\` — Modal Lembar Kendali Reviu
  - \`VersionHistoryModal.tsx\` — Modal riwayat versi & catatan reviu
  - \`DocumentPreviewModal.tsx\` — Modal pratinjau naskah
  - \`KmContext.tsx\` — Provider Auth & Toast mandiri (dilengkapi Role Switcher opsional)
  - \`documentsApi.ts\` — Client API mandiri ke \`/api/documents/*\`
  - \`types.ts\` — Seluruh definisi tipe TypeScript modul
- \`backend/kendali-mutu-pengawasan/\`
  - \`documentRoutes.ts\` — Router Express \`/api/documents/*\` (termasuk endpoint master)
  - \`documentStore.ts\` — Penyimpanan JSON lokal mandiri (\`data/kendali_mutu_pengawasan_db.json\`)
  - \`documentAuth.ts\` — Middleware otentikasi & \`requireRole(...)\`
  - \`documentSeeds.ts\` & \`masterSeeds.ts\` — Data awal kategori, persyaratan, dokumen demo & penugasan (SPT)
  - \`types.ts\` — Definisi tipe backend
  - \`server.example.ts\` — Contoh server Express mandiri
- \`package.standalone.json\` — Daftar dependensi npm yang dibutuhkan

---

## Cara Memasang ke Aplikasi Lain (3 Langkah)

### 1. Pastikan Dependensi Terpasang
Pastikan aplikasi tujuan sudah memiliki:
- \`react\`, \`react-dom\`, \`lucide-react\`, \`express\`, dan Tailwind CSS.

### 2. Pasang Backend Express
1. Salin folder \`backend/kendali-mutu-pengawasan/\` ke folder \`server/\` di aplikasi tujuan.
2. Di file \`server.ts\` aplikasi tujuan, mount router:
   \`\`\`ts
   import { documentAuthMiddleware } from './kendali-mutu-pengawasan/documentAuth.ts';
   import documentRoutes from './kendali-mutu-pengawasan/documentRoutes.ts';

   app.use(express.json({ limit: '15mb' }));
   app.use('/api/documents', documentAuthMiddleware, documentRoutes);
   \`\`\`
   *(Jika aplikasi Anda sudah punya middleware auth yang mengisi \`req.currentUser\`, \`documentAuthMiddleware\` otomatis memakainya tanpa menimpa.)*

### 3. Pasang Frontend React
1. Salin folder \`frontend/kendali-mutu-pengawasan/\` ke \`src/modules/kendali-mutu-pengawasan/\` di aplikasi tujuan.
2. Tampilkan komponen di halaman/route yang diinginkan:
   \`\`\`tsx
   import { KendaliMutuPengawasanModule } from './modules/kendali-mutu-pengawasan';

   export function HalamanKendaliMutu() {
     return (
       <KendaliMutuPengawasanModule
         // Opsional: kirim user yang sedang login dari aplikasi Anda
         // externalUser={{ id: 'u1', username: 'dalnis', name: 'Nama Pejabat', email: '...', role: 'DALNIS' }}
         // showRoleSwitcher={false}
       />
     );
   }
   \`\`\`

---

## Integrasi Data Penugasan (SPT) Aplikasi Lain
Secara default, modul memuat contoh penugasan (SPT) dari \`data/kendali_mutu_pengawasan_db.json\`. Jika ingin menyinkronkan daftar penugasan dari database aplikasi Anda:
\`\`\`ts
import { documentStore } from './kendali-mutu-pengawasan/documentStore.ts';

documentStore.setExternalAssignments(daftarPenugasanDariAplikasiAnda);
\`\`\`
`;
}

export function buildStandaloneDocumentZip(): Buffer {
  const sharedTypes = buildStandaloneTypesFile();

  const entries: ZipEntryInput[] = [
    { name: 'README.md', content: buildReadmeFile() },
    { name: 'package.standalone.json', content: buildPackageJsonExample() },

    // Frontend standalone module
    { name: 'frontend/kendali-mutu-pengawasan/types.ts', content: sharedTypes },
    { name: 'frontend/kendali-mutu-pengawasan/KmContext.tsx', content: buildStandaloneContextFile() },
    { name: 'frontend/kendali-mutu-pengawasan/documentsApi.ts', content: buildStandaloneApiFile() },
    {
      name: 'frontend/kendali-mutu-pengawasan/DocumentPreviewModal.tsx',
      content: transformFrontendComponent('src/components/documents/DocumentPreviewModal.tsx'),
    },
    {
      name: 'frontend/kendali-mutu-pengawasan/VersionHistoryModal.tsx',
      content: transformVersionHistoryModal(),
    },
    {
      name: 'frontend/kendali-mutu-pengawasan/ReviewDocumentModal.tsx',
      content: transformReviewDocumentModal(),
    },
    {
      name: 'frontend/kendali-mutu-pengawasan/UploadDocumentModal.tsx',
      content: transformUploadDocumentModal(),
    },
    {
      name: 'frontend/kendali-mutu-pengawasan/ReviewQueueView.tsx',
      content: transformFrontendComponent('src/components/documents/ReviewQueueView.tsx'),
    },
    {
      name: 'frontend/kendali-mutu-pengawasan/DocumentRequirementsManager.tsx',
      content: transformFrontendComponent('src/components/documents/DocumentRequirementsManager.tsx'),
    },
    {
      name: 'frontend/kendali-mutu-pengawasan/DocumentControlCenter.tsx',
      content: transformDocumentControlCenter(),
    },
    { name: 'frontend/kendali-mutu-pengawasan/index.tsx', content: buildStandaloneEntryFile() },

    // Backend standalone module
    { name: 'backend/kendali-mutu-pengawasan/types.ts', content: sharedTypes },
    { name: 'backend/kendali-mutu-pengawasan/masterSeeds.ts', content: buildStandaloneMasterSeedsFile() },
    { name: 'backend/kendali-mutu-pengawasan/documentSeeds.ts', content: buildStandaloneDocumentSeedsFile() },
    { name: 'backend/kendali-mutu-pengawasan/documentStore.ts', content: buildStandaloneStoreFile() },
    { name: 'backend/kendali-mutu-pengawasan/documentAuth.ts', content: buildStandaloneBackendAuthFile() },
    { name: 'backend/kendali-mutu-pengawasan/documentRoutes.ts', content: transformBackendRoutesFile() },
    { name: 'backend/kendali-mutu-pengawasan/server.example.ts', content: buildStandaloneServerExampleFile() },
  ];

  return buildZipBuffer(entries);
}
