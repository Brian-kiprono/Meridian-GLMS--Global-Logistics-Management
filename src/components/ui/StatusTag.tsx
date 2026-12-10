import {
  AlertTriangle,
  Anchor,
  CheckCircle2,
  Clock,
  FileText,
  PauseCircle,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react';
import React from 'react';

export type SemanticTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const TONE_CLASSES: Record<SemanticTone, string> = {
  success:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300',
  warning:
    'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300',
  danger:
    'border-red-200 bg-red-50 text-red-800 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-300',
  info:
    'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-300',
  neutral:
    'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export function resolveStatusTone(status: string): SemanticTone {
  const s = status.toLowerCase();
  if (
    ['delivered', 'completed', 'paid', 'active', 'passed', 'available', 'confirmed'].includes(s)
  ) {
    return 'success';
  }
  if (
    ['delayed', 'overdue', 'failed', 'cancelled', 'flagged', 'suspended', 'critical'].includes(s)
  ) {
    return 'danger';
  }
  if (
    [
      'customs_clearance',
      'on_hold',
      'partially_paid',
      'pending',
      'pending_confirmation',
      'maintenance',
      'warning',
      'rescheduled',
      'held',
    ].includes(s)
  ) {
    return 'warning';
  }
  if (
    ['in_transit', 'dispatched', 'out_for_delivery', 'in_progress', 'booked', 'at_port', 'in_use', 'assigned', 'issued', 'quoted'].includes(s)
  ) {
    return 'info';
  }
  return 'neutral';
}

function getToneIcon(status: string, tone: SemanticTone) {
  const s = status.toLowerCase();
  if (s === 'at_port') return <Anchor className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  if (s === 'in_transit' || s === 'out_for_delivery' || s === 'dispatched') {
    return <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
  if (s === 'customs_clearance') {
    return <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
  if (s === 'on_hold') return <PauseCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  if (s === 'draft') return <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;

  switch (tone) {
    case 'success':
      return <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'warning':
      return <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'danger':
      return <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    default:
      return <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
}

export const StatusTag: React.FC<{ status: string; label?: string }> = ({ status, label }) => {
  const tone = resolveStatusTone(status);
  const text = label ?? status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${TONE_CLASSES[tone]}`}
    >
      {getToneIcon(status, tone)}
      <span>{text}</span>
    </span>
  );
};
