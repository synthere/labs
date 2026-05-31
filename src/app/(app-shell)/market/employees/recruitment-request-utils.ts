import type { RecruitmentRequestStatus } from '@/types/market';

export function getRequestStatusBadgeVariant(status: RecruitmentRequestStatus) {
  if (status === 'open') return 'warning';
  if (status === 'filled') return 'success';
  if (status === 'expired' || status === 'cancelled') return 'error';
  return 'muted';
}
