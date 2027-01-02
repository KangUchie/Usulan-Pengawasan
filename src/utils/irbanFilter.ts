import { IrbanCode, UserProfile, UserRole } from '../types';

export function shouldFilterByIrban(role: UserRole): boolean {
  return role !== 'Admin' && role !== 'Inspektur';
}

export function normalizeIrbanName(raw?: string | null): string {
  const val = (raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!val) return '';
  if (val === 'irban wilayah i' || val === 'irban i' || val === 'irban 1') return 'irban i';
  if (val === 'irban wilayah ii' || val === 'irban ii' || val === 'irban 2') return 'irban ii';
  if (val === 'irban wilayah iii' || val === 'irban iii' || val === 'irban 3') return 'irban iii';
  if (
    val === 'irban arb' ||
    val === 'irban akuntabilitas & rb' ||
    val === 'irban wilayah iv' ||
    val === 'irban iv'
  ) {
    return 'irban arb';
  }
  if (val === 'irban khusus' || val === 'irbansus') return 'irban khusus';
  if (val === 'sekretariat') return 'sekretariat';
  return val;
}

export function getScopedIrbanForUser(activeUser: UserProfile): IrbanCode | undefined {
  if (shouldFilterByIrban(activeUser.role)) {
    return activeUser.irban;
  }
  return undefined;
}

export function filterListByIrban<
  T extends { irban?: string | null; wilayahIrban?: string | null; pelaksanaIrban?: string | null },
>(list: T[], activeUser: UserProfile): T[] {
  const scopedIrban = getScopedIrbanForUser(activeUser);
  if (!scopedIrban) {
    return list;
  }
  const normalizedUserIrban = normalizeIrbanName(scopedIrban);
  return list.filter((item) => {
    const itemIrban = item.irban || item.wilayahIrban || item.pelaksanaIrban;
    if (!itemIrban) return true;
    return normalizeIrbanName(itemIrban) === normalizedUserIrban;
  });
}
