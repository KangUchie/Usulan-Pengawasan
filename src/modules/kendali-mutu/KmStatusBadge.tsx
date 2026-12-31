import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileEdit,
  Lock,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { KmDocumentStatus } from '../../types';
import { KM_STATUS_LABELS } from './kmSeeds';

const STATUS_STYLE_MAP: Record<
  KmDocumentStatus,
  { className: string; icon: React.FC<{ className?: string }> }
> = {
  BELUM_ADA: {
    className: 'bg-surface-container text-on-surface-variant border-outline',
    icon: Clock,
  },
  DRAFT: {
    className: 'bg-surface-container text-on-surface-variant border-outline',
    icon: FileEdit,
  },
  DIUPLOAD: {
    className: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
    icon: Upload,
  },
  DIREVIEW: {
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
    icon: Clock,
  },
  PERLU_PERBAIKAN: {
    className: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    icon: AlertCircle,
  },
  REVISI: {
    className: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
    icon: AlertCircle,
  },
  REVIEW_ULANG: {
    className: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800',
    icon: RefreshCw,
  },
  DISETUJUI: {
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
    icon: CheckCircle2,
  },
  FINAL: {
    className: 'bg-primary/10 text-primary border-primary/30',
    icon: Lock,
  },
};

export const KmStatusBadge: React.FC<{ status: KmDocumentStatus; compact?: boolean }> = ({
  status,
  compact = false,
}) => {
  const meta = STATUS_STYLE_MAP[status] || STATUS_STYLE_MAP.BELUM_ADA;
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border font-medium whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs'
      } ${meta.className}`}
    >
      <Icon className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
      <span>{KM_STATUS_LABELS[status]}</span>
    </span>
  );
};
