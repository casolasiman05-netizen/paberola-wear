import type { Branch } from './types';

const BRANCH_LABELS: Record<string, string> = {
  'BRN-001': 'Talisay (Main) Branch',
  'BRN-002': 'Bacolod Branch',
};

/**
 * Formats an internal branch ID into a user-facing branch display name
 * without exposing raw BRN-001 / BRN-002 identifiers in the UI.
 */
export function formatBranchName(branchId?: string | null, branches?: Branch[]): string {
  if (!branchId) return 'Org-wide';
  if (BRANCH_LABELS[branchId]) return BRANCH_LABELS[branchId];
  const found = branches?.find((b) => b.branch_id === branchId);
  return found?.branch_name || 'Main Branch';
}
