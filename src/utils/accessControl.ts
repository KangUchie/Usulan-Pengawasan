import { NavRoute, PermissionKey, RolePermissionMap, UserRole } from '../types';

export const ADMIN_ONLY_ROUTES: readonly NavRoute[] = ['master', 'pengaturan'];
export const ADMIN_ONLY_PERMISSIONS: readonly PermissionKey[] = [
  'manage_master',
  'manage_settings',
];

export const ROUTE_REQUIRED_PERMISSION: Partial<Record<NavRoute, PermissionKey>> = {
  dashboard: 'view_dashboard',
  pkpt: 'manage_pkpt',
  ranwas: 'manage_ranwas',
  'kendali-mutu': 'manage_km',
  usulan: 'create_usulan',
  daftar: 'view_daftar',
  verifikasi: 'verify_usulan',
  'persetujuan-irban': 'approve_irban',
  'persetujuan-inspektur': 'approve_inspektur',
  'nomor-sp': 'issue_sp',
  generator: 'generate_docs',
  monitoring: 'manage_monitoring',
  arsip: 'view_arsip',
  'master-dokumen': 'view_master_dokumen',
  master: 'manage_master',
  pengaturan: 'manage_settings',
};

export function isAdminOnlyRoute(route: NavRoute): boolean {
  return ADMIN_ONLY_ROUTES.includes(route);
}

export function isAdminOnlyPermission(perm: PermissionKey): boolean {
  return ADMIN_ONLY_PERMISSIONS.includes(perm);
}

export function sanitizeRolePermissions(map: RolePermissionMap): RolePermissionMap {
  const roles: UserRole[] = [
    'Admin',
    'Inspektur',
    'Irban',
    'Pengendali Teknis',
    'Ketua Tim',
    'Anggota',
  ];
  const next = { ...map };
  roles.forEach((role) => {
    const rawList = Array.isArray(next[role]) ? next[role] : [];
    const deduped = Array.from(new Set(rawList));
    if (role === 'Admin') {
      ADMIN_ONLY_PERMISSIONS.forEach((perm) => {
        if (!deduped.includes(perm)) deduped.push(perm);
      });
      if (!deduped.includes('view_dashboard')) deduped.push('view_dashboard');
      next[role] = deduped;
    } else {
      next[role] = deduped.filter((perm) => !ADMIN_ONLY_PERMISSIONS.includes(perm));
    }
  });
  return next;
}

export function checkRouteAccess(
  route: NavRoute,
  role: UserRole,
  permissions: PermissionKey[]
): boolean {
  // Halaman Master Data dan Pengaturan mutlak hanya untuk akun Admin
  if (isAdminOnlyRoute(route)) {
    return role === 'Admin';
  }
  const required = ROUTE_REQUIRED_PERMISSION[route];
  if (!required) return true;
  return permissions.includes(required);
}

export function checkPermission(
  perm: PermissionKey,
  role: UserRole,
  permissions: PermissionKey[]
): boolean {
  if (isAdminOnlyPermission(perm)) {
    return role === 'Admin';
  }
  return permissions.includes(perm);
}
