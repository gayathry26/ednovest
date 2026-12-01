export interface WorkflowStepDef {
  order: number;
  role: string;
  label: string;
}

export const APPROVAL_ENTITY_TYPES = [
  { key: 'LEAVE', label: 'Staff / Student Leave' },
  { key: 'FEE_CONCESSION', label: 'Fee Waiver / Concession' },
  { key: 'TC_REQUEST', label: 'Transfer Certificate (TC)' },
  { key: 'PURCHASE_REQUISITION', label: 'Purchase Requisition' },
  { key: 'GATE_PASS', label: 'Early Exit / Gate Pass' },
  { key: 'CERTIFICATE_REQUEST', label: 'Bonafide / Certificate Request' },
  { key: 'OUTING_PASS', label: 'Hostel Outing Pass' },
] as const;

export function parseWorkflowSteps(stepsJson: string): WorkflowStepDef[] {
  try {
    const parsed = JSON.parse(stepsJson);
    if (Array.isArray(parsed)) {
      return parsed.map((s, idx) => ({
        order: Number(s.order || idx + 1),
        role: String(s.role || 'PRINCIPAL'),
        label: String(s.label || `Step ${idx + 1}`),
      }));
    }
  } catch {}
  return [{ order: 1, role: 'PRINCIPAL', label: 'Principal Approval' }];
}

export function canRoleActOnStep(userRole: string, requiredRole: string): boolean {
  if (userRole === 'SUPER_ADMIN' || userRole === 'SCHOOL_ADMIN') return true;
  if (userRole === requiredRole) return true;
  if (requiredRole === 'PRINCIPAL' && userRole === 'VICE_PRINCIPAL') return true;
  return false;
}
