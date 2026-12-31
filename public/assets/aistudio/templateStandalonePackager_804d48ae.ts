import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import {
  initialUsers,
  initialInspectionTypes,
  initialDocumentCategories,
  initialDocumentRequirements,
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

function transformDocumentRequirementsManager(): string {
  let content = fs.readFileSync(
    path.resolve(ROOT_DIR, 'src/components/documents/DocumentRequirementsManager.tsx'),
    'utf8'
  );
  content = stripExcludedBlocks(content);
  content = content
    .replace(/from\s+['"]\.\.\/\.\.\/types\/index\.ts['"]/g, "from './types.ts'")
    .replace(/from\s+['"]\.\.\/\.\.\/lib\/api\.ts['"]/g, "from './templateApi.ts'")
    .replace(/from\s+['"]\.\.\/\.\.\/context\/AuthContext\.tsx['"]/g, "from './TemplateContext.tsx'")
    .replace(/from\s+['"]\.\.\/\.\.\/context\/ToastContext\.tsx['"]/g, "from './TemplateContext.tsx'")
    .replace(
      '<span>Master Template Dokumen Pengawasan (Document Requirements Config)</span>',
      '<span>Master Tenplet Dokumen</span>'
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
  nip?: string;
  position_title?: string;
}

export interface InspectionType {
  id: string;
  code: string;
  name: string;
  category: string;
  default_days: number;
  description: string;
}

export type DocumentStage = 'PERENCANAAN' | 'PELAKSANAAN' | 'PELAPORAN';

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
`;
}

function buildStandaloneContextFile(): string {
  return `import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User, UserRole } from './types.ts';
import { setTemplateApiConfig, templateApi } from './templateApi.ts';

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

interface TemplateAuthContextValue {
  user: User | null;
  role: UserRole;
  personas: User[];
  switchRole: (role: UserRole) => void;
  hasPermission: (action: string) => boolean;
}

interface TemplateToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const DEFAULT_ADMIN: User = {
  id: 'usr-8',
  username: 'admin',
  name: 'Administrator Template Dokumen',
  email: 'admin@instansi.go.id',
  role: 'ADMIN',
  nip: '198501152010011001',
  position_title: 'Administrator Master Tenplet Dokumen',
};

const TemplateAuthContext = createContext<TemplateAuthContextValue | null>(null);
const TemplateToastContext = createContext<TemplateToastContextValue | null>(null);

export interface TemplateProviderProps {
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

export function checkTemplatePermission(role: UserRole, action: string): boolean {
  if (role === 'ADMIN') return true;
  switch (action) {
    case 'create_program':
    case 'manage_templates':
      return ['INSPEKTUR', 'IRBAN'].includes(role);
    default:
      return false;
  }
}

export const TemplateProvider: React.FC<TemplateProviderProps> = ({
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
    setTemplateApiConfig({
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
    templateApi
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
      return checkTemplatePermission(currentUser.role, action);
    },
    [currentUser]
  );

  return (
    <TemplateAuthContext.Provider
      value={{
        user: currentUser,
        role: currentUser.role,
        personas,
        switchRole,
        hasPermission,
      }}
    >
      <TemplateToastContext.Provider value={{ showToast }}>
        {!externalUser && showRoleSwitcher && personas.length > 1 && (
          <div className="bg-slate-900 text-white px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-semibold text-slate-200">
              Master Tenplet Dokumen (Mandiri) &mdash; {currentUser.name} ({currentUser.role})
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
      </TemplateToastContext.Provider>
    </TemplateAuthContext.Provider>
  );
};

export function useAuth(): TemplateAuthContextValue {
  const ctx = useContext(TemplateAuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam <TemplateProvider>');
  }
  return ctx;
}

export function useToast(): TemplateToastContextValue {
  const ctx = useContext(TemplateToastContext);
  if (!ctx) {
    throw new Error('useToast harus digunakan di dalam <TemplateProvider>');
  }
  return ctx;
}
`;
}

function buildStandaloneApiFile(): string {
  return `import {
  DocumentCategory,
  DocumentRequirement,
  InspectionType,
  User,
} from './types.ts';

let apiConfig = {
  baseUrl: '',
  userId: 'usr-8',
  userRole: 'ADMIN',
};

export function setTemplateApiConfig(cfg: Partial<typeof apiConfig>) {
  apiConfig = {
    ...apiConfig,
    ...Object.fromEntries(Object.entries(cfg).filter(([, v]) => v !== undefined)),
  };
}

class TemplateApiClient {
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
    return this.request('/api/document-templates/master/personas');
  }

  public getInspectionTypes(): Promise<{ inspection_types: InspectionType[] }> {
    return this.request('/api/document-templates/master/inspection-types');
  }

  public getDocumentCategories(): Promise<{ categories: DocumentCategory[] }> {
    return this.request('/api/document-templates/categories');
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
    return this.request(\`/api/document-templates/requirements?\${q.toString()}\`);
  }

  public createDocumentRequirement(
    data: Partial<DocumentRequirement>
  ): Promise<{ requirement: DocumentRequirement }> {
    return this.request('/api/document-templates/requirements', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public updateDocumentRequirement(
    id: string,
    data: Partial<DocumentRequirement>
  ): Promise<{ requirement: DocumentRequirement }> {
    return this.request(\`/api/document-templates/requirements/\${id}\`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  public deleteDocumentRequirement(id: string): Promise<{ message: string }> {
    return this.request(\`/api/document-templates/requirements/\${id}\`, {
      method: 'DELETE',
    });
  }
}

export const templateApi = new TemplateApiClient();
export const api = templateApi;
`;
}

function buildStandaloneEntryFile(): string {
  return `import React from 'react';
import { TemplateProvider, TemplateProviderProps } from './TemplateContext.tsx';
import { DocumentRequirementsManager } from './DocumentRequirementsManager.tsx';

export type MasterTenpletDokumenModuleProps = Omit<TemplateProviderProps, 'children'>;

export const MasterTenpletDokumenModule: React.FC<MasterTenpletDokumenModuleProps> = (
  providerProps
) => {
  return (
    <TemplateProvider {...providerProps}>
      <div className="p-6 max-w-7xl mx-auto">
        <DocumentRequirementsManager />
      </div>
    </TemplateProvider>
  );
};

export { DocumentRequirementsManager } from './DocumentRequirementsManager.tsx';
export { TemplateProvider, useAuth, useToast } from './TemplateContext.tsx';
export { templateApi, setTemplateApiConfig } from './templateApi.ts';
export * from './types.ts';
export default MasterTenpletDokumenModule;
`;
}

function buildStandaloneBackendSeedsFile(): string {
  return `import {
  DocumentCategory,
  DocumentRequirement,
  InspectionType,
  User,
} from './types.ts';

export const initialUsers: User[] = ${JSON.stringify(initialUsers, null, 2)};

export const initialInspectionTypes: InspectionType[] = ${JSON.stringify(initialInspectionTypes, null, 2)};

export const initialDocumentCategories: DocumentCategory[] = ${JSON.stringify(initialDocumentCategories, null, 2)};

export const initialDocumentRequirements: DocumentRequirement[] = ${JSON.stringify(initialDocumentRequirements, null, 2)};
`;
}

function buildStandaloneStoreFile(): string {
  return `import fs from 'fs';
import path from 'path';
import {
  AuditLog,
  DocumentCategory,
  DocumentRequirement,
  InspectionType,
  User,
  UserRole,
} from './types.ts';
import {
  initialDocumentCategories,
  initialDocumentRequirements,
  initialInspectionTypes,
  initialUsers,
} from './templateSeeds.ts';

const DB_FILE_PATH = path.resolve(process.cwd(), 'data', 'master_tenplet_dokumen_db.json');

interface TemplateDatabaseState {
  users: User[];
  inspection_types: InspectionType[];
  document_categories: DocumentCategory[];
  document_requirements: DocumentRequirement[];
  audit_logs: AuditLog[];
}

class StandaloneTemplateStore {
  private state: TemplateDatabaseState;

  constructor() {
    this.state = this.loadOrSeed();
  }

  private loadOrSeed(): TemplateDatabaseState {
    try {
      if (fs.existsSync(DB_FILE_PATH)) {
        const raw = fs.readFileSync(DB_FILE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as Partial<TemplateDatabaseState>;
        if (parsed && Array.isArray(parsed.document_requirements)) {
          return {
            users: Array.isArray(parsed.users) && parsed.users.length ? parsed.users : initialUsers,
            inspection_types:
              Array.isArray(parsed.inspection_types) && parsed.inspection_types.length
                ? parsed.inspection_types
                : initialInspectionTypes,
            document_categories:
              Array.isArray(parsed.document_categories) && parsed.document_categories.length
                ? parsed.document_categories
                : initialDocumentCategories,
            document_requirements: parsed.document_requirements,
            audit_logs: Array.isArray(parsed.audit_logs) ? parsed.audit_logs : [],
          };
        }
      }
    } catch (err) {
      console.error('[MasterTenpletDokumen] Gagal memuat DB JSON, membuat seed awal:', err);
    }

    const seeded: TemplateDatabaseState = {
      users: initialUsers,
      inspection_types: initialInspectionTypes,
      document_categories: initialDocumentCategories,
      document_requirements: initialDocumentRequirements,
      audit_logs: [],
    };
    this.saveToDisk(seeded);
    return seeded;
  }

  private saveToDisk(data: TemplateDatabaseState) {
    try {
      const dir = path.dirname(DB_FILE_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(DB_FILE_PATH, JSON.stringify(data, null, 2), 'utf8');
    } catch (err) {
      console.error('[MasterTenpletDokumen] Gagal menyimpan DB JSON:', err);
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

  public getUsers() {
    return this.state.users;
  }
  public getUserById(id: string) {
    return this.state.users.find((u) => u.id === id);
  }
  public getUserByRole(role: UserRole) {
    return this.state.users.find((u) => u.role === role);
  }
  public getInspectionTypes() {
    return this.state.inspection_types;
  }
  public getDocumentCategories(): DocumentCategory[] {
    return [...this.state.document_categories].sort((a, b) => a.sequence - b.sequence);
  }

  public createDocumentCategory(
    data: Partial<DocumentCategory>,
    actor?: User
  ): DocumentCategory {
    const now = new Date().toISOString();
    const newCat: DocumentCategory = {
      id: \`cat-\${Date.now()}\`,
      code: data.code || \`CAT-\${Date.now()}\`,
      name: data.name || 'Kategori Baru',
      stage: data.stage || 'PELAKSANAAN',
      sequence: data.sequence || this.state.document_categories.length + 1,
      description: data.description || '',
      is_active: data.is_active ?? true,
      created_at: now,
      updated_at: now,
    };
    this.state.document_categories.push(newCat);
    this.persist();
    if (actor) {
      this.logAudit({
        user_id: actor.id,
        user_name: actor.name,
        user_role: actor.role,
        action: 'CREATE',
        module: 'MASTER_TENPLET_DOKUMEN',
        record_id: newCat.id,
        record_title: newCat.name,
        new_data: newCat,
        notes: \`Menambahkan kategori dokumen baru: \${newCat.name}\`,
      });
    }
    return newCat;
  }

  public updateDocumentCategory(
    id: string,
    data: Partial<DocumentCategory>,
    actor?: User
  ): DocumentCategory | null {
    const cat = this.state.document_categories.find((c) => c.id === id);
    if (!cat) return null;
    const oldData = { ...cat };
    Object.assign(cat, data, { updated_at: new Date().toISOString() });
    this.persist();
    if (actor) {
      this.logAudit({
        user_id: actor.id,
        user_name: actor.name,
        user_role: actor.role,
        action: 'UPDATE',
        module: 'MASTER_TENPLET_DOKUMEN',
        record_id: cat.id,
        record_title: cat.name,
        old_data: oldData,
        new_data: cat,
        notes: \`Memperbarui kategori dokumen: \${cat.name}\`,
      });
    }
    return cat;
  }

  public getDocumentRequirements(filter?: {
    category_id?: string;
    applies_to?: string;
    inspection_type_id?: string;
  }): DocumentRequirement[] {
    return this.state.document_requirements
      .filter((r) => {
        if (!r.is_active) return false;
        if (filter?.category_id && r.category_id !== filter.category_id) return false;
        if (filter?.applies_to && r.applies_to !== 'SEMUA' && r.applies_to !== filter.applies_to) {
          return false;
        }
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

  public createDocumentRequirement(
    data: Partial<DocumentRequirement>,
    actor?: User
  ): DocumentRequirement {
    const now = new Date().toISOString();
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
      created_at: now,
      updated_at: now,
    };
    this.state.document_requirements.push(newReq);
    this.persist();
    if (actor) {
      this.logAudit({
        user_id: actor.id,
        user_name: actor.name,
        user_role: actor.role,
        action: 'CREATE',
        module: 'MASTER_TENPLET_DOKUMEN',
        record_id: newReq.id,
        record_title: newReq.document_name,
        new_data: newReq,
        notes: \`Menambahkan template persyaratan dokumen: \${newReq.document_name}\`,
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
        module: 'MASTER_TENPLET_DOKUMEN',
        record_id: req.id,
        record_title: req.document_name,
        old_data: oldData,
        new_data: req,
        notes: \`Memperbarui template persyaratan dokumen: \${req.document_name}\`,
      });
    }
    return req;
  }

  public deleteDocumentRequirement(id: string, actor?: User): boolean {
    const req = this.state.document_requirements.find((r) => r.id === id);
    if (!req) return false;
    req.is_active = false;
    req.updated_at = new Date().toISOString();
    this.persist();
    if (actor) {
      this.logAudit({
        user_id: actor.id,
        user_name: actor.name,
        user_role: actor.role,
        action: 'DELETE',
        module: 'MASTER_TENPLET_DOKUMEN',
        record_id: req.id,
        record_title: req.document_name,
        notes: \`Menonaktifkan template persyaratan dokumen: \${req.document_name}\`,
      });
    }
    return true;
  }
}

export const templateStore = new StandaloneTemplateStore();
export const db = templateStore;
`;
}

function buildStandaloneBackendAuthFile(): string {
  return `import { Request, Response, NextFunction } from 'express';
import { templateStore } from './templateStore.ts';
import { User, UserRole } from './types.ts';

declare global {
  namespace Express {
    interface Request {
      currentUser?: User;
    }
  }
}

export function templateAuthMiddleware(req: Request, _res: Response, next: NextFunction) {
  if (req.currentUser) return next();

  const roleHeader = req.headers['x-current-role'] as UserRole | undefined;
  const userIdHeader = req.headers['x-user-id'] as string | undefined;

  let user: User | undefined;
  if (userIdHeader) {
    user = templateStore.getUserById(userIdHeader);
  }
  if (!user && roleHeader) {
    user = templateStore.getUserByRole(roleHeader);
  }
  if (!user) {
    user = templateStore.getUsers()[0];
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

function buildStandaloneRoutesFile(): string {
  return `import { Router } from 'express';
import { db } from './templateStore.ts';
import { requireRole } from './templateAuth.ts';

const router = Router();

const getActor = (req: any) =>
  req.currentUser ||
  db.getUserByRole('ADMIN') || {
    id: 'usr-8',
    name: 'Administrator Template Dokumen',
    role: 'ADMIN' as const,
    email: 'admin@instansi.go.id',
    username: 'admin',
  };

// Standalone master endpoints
router.get('/master/personas', (_req, res) => {
  res.json({ personas: db.getUsers() });
});

router.get('/master/inspection-types', (_req, res) => {
  res.json({ inspection_types: db.getInspectionTypes() });
});

// Categories
router.get('/categories', (_req, res) => {
  res.json({ categories: db.getDocumentCategories() });
});

router.post('/categories', requireRole(['ADMIN', 'INSPEKTUR']), (req, res) => {
  const category = db.createDocumentCategory(req.body, getActor(req));
  res.status(201).json({ category });
});

router.put('/categories/:id', requireRole(['ADMIN', 'INSPEKTUR']), (req, res) => {
  const updated = db.updateDocumentCategory(req.params.id, req.body, getActor(req));
  if (!updated) {
    return res.status(404).json({ error: 'Kategori dokumen tidak ditemukan' });
  }
  res.json({ category: updated });
});

// Requirements (Template Dokumen)
router.get('/requirements', (req, res) => {
  const { category_id, applies_to, inspection_type_id } = req.query;
  const requirements = db.getDocumentRequirements({
    category_id: category_id as string | undefined,
    applies_to: applies_to as string | undefined,
    inspection_type_id: inspection_type_id as string | undefined,
  });
  res.json({ requirements });
});

router.post('/requirements', requireRole(['ADMIN', 'INSPEKTUR']), (req, res) => {
  const newReq = db.createDocumentRequirement(req.body, getActor(req));
  res.status(201).json({ requirement: newReq });
});

router.put('/requirements/:id', requireRole(['ADMIN', 'INSPEKTUR']), (req, res) => {
  const updated = db.updateDocumentRequirement(req.params.id, req.body, getActor(req));
  if (!updated) {
    return res.status(404).json({ error: 'Persyaratan dokumen tidak ditemukan' });
  }
  res.json({ requirement: updated });
});

router.delete('/requirements/:id', requireRole(['ADMIN', 'INSPEKTUR']), (req, res) => {
  const ok = db.deleteDocumentRequirement(req.params.id, getActor(req));
  if (!ok) {
    return res.status(404).json({ error: 'Persyaratan dokumen tidak ditemukan' });
  }
  res.json({ message: 'Persyaratan dokumen dinonaktifkan' });
});

export default router;
`;
}

function buildStandaloneServerExampleFile(): string {
  return `import express from 'express';
import { templateAuthMiddleware } from './templateAuth.ts';
import templateRoutes from './templateRoutes.ts';

/**
 * Contoh pemasangan Modul Master Tenplet Dokumen (Mandiri) pada Express Server.
 * Jalankan mandiri dengan: npx tsx backend/master-tenplet-dokumen/server.example.ts
 */
const app = express();
const PORT = parseInt(process.env.PORT || '3003', 10);

app.use(express.json({ limit: '5mb' }));
app.use('/api/document-templates', templateAuthMiddleware, templateRoutes);

app.listen(PORT, '0.0.0.0', () => {
  console.log(\`[Master Tenplet Dokumen Standalone] API aktif di http://localhost:\${PORT}/api/document-templates\`);
});
`;
}

function buildPackageJsonExample(): string {
  return JSON.stringify(
    {
      name: 'master-tenplet-dokumen-mandiri',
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
  return `# Master Tenplet Dokumen (Versi Mandiri)

Paket ini berisi seluruh komponen **Frontend (React + TypeScript + Tailwind CSS)** dan **Backend (Express + penyimpanan JSON lokal)** untuk modul **Master Tenplet Dokumen** (Master Template Dokumen Pengawasan), mencakup:
- **Daftar & Filter Persyaratan Dokumen** per jenis pengawasan (Audit, Reviu, Evaluasi, Monitoring, Investigasi, dll.) dan tahapan (Perencanaan, Pelaksanaan, Pelaporan)
- **Tambah & Ubah Template Dokumen** (kode, nama dokumen, deskripsi/standar pengujian, kategori, status wajib/opsional, kewajiban reviu/persetujuan, format berkas & batas ukuran)
- **Master Kategori Dokumen** & endpoint nonaktifkan persyaratan (\`DELETE /requirements/:id\`)
- **Audit Trail** setiap perubahan template dokumen

Seluruh impor internal sudah dibuat mandiri agar dapat langsung diunggah/dipasang ke aplikasi lain tanpa bergantung pada file internal SIKAWAN.

---

## Isi Paket

- \`frontend/master-tenplet-dokumen/\`
  - \`index.tsx\` — Komponen siap pakai \`<MasterTenpletDokumenModule />\`
  - \`DocumentRequirementsManager.tsx\` — Halaman utama **Master Tenplet Dokumen**
  - \`TemplateContext.tsx\` — Provider Auth & Toast mandiri (dilengkapi Role Switcher opsional)
  - \`templateApi.ts\` — Client API mandiri ke \`/api/document-templates/*\`
  - \`types.ts\` — Seluruh definisi tipe TypeScript modul
- \`backend/master-tenplet-dokumen/\`
  - \`templateRoutes.ts\` — Router Express \`/api/document-templates/*\`
  - \`templateStore.ts\` — Penyimpanan JSON lokal mandiri (\`data/master_tenplet_dokumen_db.json\`)
  - \`templateAuth.ts\` — Middleware otentikasi & \`requireRole(...)\`
  - \`templateSeeds.ts\` — Data awal kategori, persyaratan dokumen, jenis pengawasan & akun peran
  - \`types.ts\` — Definisi tipe backend
  - \`server.example.ts\` — Contoh server Express mandiri
- \`package.standalone.json\` — Daftar dependensi npm yang dibutuhkan

---

## Cara Memasang ke Aplikasi Lain (3 Langkah)

### 1. Pastikan Dependensi Terpasang
Pastikan aplikasi tujuan sudah memiliki:
- \`react\`, \`react-dom\`, \`lucide-react\`, \`express\`, dan Tailwind CSS.

### 2. Pasang Backend Express
1. Salin folder \`backend/master-tenplet-dokumen/\` ke folder \`server/\` di aplikasi tujuan.
2. Di file \`server.ts\` aplikasi tujuan, mount router:
   \`\`\`ts
   import { templateAuthMiddleware } from './master-tenplet-dokumen/templateAuth.ts';
   import templateRoutes from './master-tenplet-dokumen/templateRoutes.ts';

   app.use(express.json({ limit: '5mb' }));
   app.use('/api/document-templates', templateAuthMiddleware, templateRoutes);
   \`\`\`
   *(Jika aplikasi Anda sudah punya middleware auth yang mengisi \`req.currentUser\`, \`templateAuthMiddleware\` otomatis memakainya tanpa menimpa.)*

### 3. Pasang Frontend React
1. Salin folder \`frontend/master-tenplet-dokumen/\` ke \`src/modules/master-tenplet-dokumen/\` di aplikasi tujuan.
2. Tampilkan komponen di halaman/route yang diinginkan:
   \`\`\`tsx
   import { MasterTenpletDokumenModule } from './modules/master-tenplet-dokumen';

   export function HalamanMasterTenplet() {
     return (
       <MasterTenpletDokumenModule
         // Opsional: kirim user yang sedang login dari aplikasi Anda
         // externalUser={{ id: 'u1', username: 'admin', name: 'Admin', email: '...', role: 'ADMIN' }}
         // showRoleSwitcher={false}
       />
     );
   }
   \`\`\`
`;
}

export function buildStandaloneTemplateZip(): Buffer {
  const sharedTypes = buildStandaloneTypesFile();

  const entries: ZipEntryInput[] = [
    { name: 'README.md', content: buildReadmeFile() },
    { name: 'package.standalone.json', content: buildPackageJsonExample() },

    // Frontend standalone module
    { name: 'frontend/master-tenplet-dokumen/types.ts', content: sharedTypes },
    { name: 'frontend/master-tenplet-dokumen/TemplateContext.tsx', content: buildStandaloneContextFile() },
    { name: 'frontend/master-tenplet-dokumen/templateApi.ts', content: buildStandaloneApiFile() },
    {
      name: 'frontend/master-tenplet-dokumen/DocumentRequirementsManager.tsx',
      content: transformDocumentRequirementsManager(),
    },
    { name: 'frontend/master-tenplet-dokumen/index.tsx', content: buildStandaloneEntryFile() },

    // Backend standalone module
    { name: 'backend/master-tenplet-dokumen/types.ts', content: sharedTypes },
    { name: 'backend/master-tenplet-dokumen/templateSeeds.ts', content: buildStandaloneBackendSeedsFile() },
    { name: 'backend/master-tenplet-dokumen/templateStore.ts', content: buildStandaloneStoreFile() },
    { name: 'backend/master-tenplet-dokumen/templateAuth.ts', content: buildStandaloneBackendAuthFile() },
    { name: 'backend/master-tenplet-dokumen/templateRoutes.ts', content: buildStandaloneRoutesFile() },
    { name: 'backend/master-tenplet-dokumen/server.example.ts', content: buildStandaloneServerExampleFile() },
  ];

  return buildZipBuffer(entries);
}
