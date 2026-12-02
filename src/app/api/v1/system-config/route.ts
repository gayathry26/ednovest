import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import {
  apiOk,
  getInstitutionScope,
  handleApiError,
  validateRequiredString,
} from '@/lib/api/foundation';
import { requireRbacPermission } from '@/lib/rbac';

const DEFAULT_CONFIGS = [
  {
    category: 'ACADEMIC',
    configKey: 'ATTENDANCE_MIN_PERCENT',
    configValue: '75',
    dataType: 'NUMBER',
    description: 'Minimum attendance percentage required for board exam eligibility (CBSE/ICSE)',
  },
  {
    category: 'ACADEMIC',
    configKey: 'MAX_WEEKLY_TEACHER_PERIODS',
    configValue: '30',
    dataType: 'NUMBER',
    description: 'Standard weekly teaching workload cap per teacher',
  },
  {
    category: 'ATTENDANCE',
    configKey: 'BIOMETRIC_LATE_CUTOFF',
    configValue: '08:45',
    dataType: 'STRING',
    description: 'Daily cutoff time (HH:MM) after which gate punches are flagged LATE',
  },
  {
    category: 'SECURITY',
    configKey: 'SESSION_MAX_AGE_DAYS',
    configValue: '7',
    dataType: 'NUMBER',
    description: 'Default login session validity in days',
  },
  {
    category: 'FINANCE',
    configKey: 'LATE_FEE_GRACE_DAYS',
    configValue: '10',
    dataType: 'NUMBER',
    description: 'Grace period in days after invoice due date before late penalty applies',
  },
];

export async function GET() {
  try {
    const auth = await requireRbacPermission('settings.view', {
      resourceLabel: 'SYSTEM_CONFIG_VIEW',
    });
    if (auth.error) return auth.error;
    const { schoolId } = getInstitutionScope(auth.user);

    const saved = await prisma.systemConfig.findMany({
      where: { schoolId },
      orderBy: [{ category: 'asc' }, { configKey: 'asc' }],
    });

    const savedKeys = new Set(saved.map((c) => c.configKey));
    const merged = [
      ...saved.map((c) => ({
        ...c,
        configValue: c.isSecret ? '••••••••' : c.configValue,
        isCustom: true,
      })),
      ...DEFAULT_CONFIGS.filter((d) => !savedKeys.has(d.configKey)).map((d) => ({
        id: `default-${d.configKey}`,
        schoolId,
        ...d,
        isSecret: false,
        isCustom: false,
      })),
    ];

    return apiOk({ configs: merged });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/system-config');
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await requireRbacPermission('settings.edit', {
      resourceLabel: 'SYSTEM_CONFIG_EDIT',
    });
    if (auth.error) return auth.error;
    const admin = auth.user;
    const { schoolId } = getInstitutionScope(admin);

    const body = await req.json();
    const configKey = validateRequiredString(body.configKey, 'Config key', 2, 80)
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_');
    const configValue = validateRequiredString(body.configValue, 'Config value', 1, 1000);
    const category = String(body.category || 'GENERAL').toUpperCase().slice(0, 40);
    const dataType = ['STRING', 'NUMBER', 'BOOLEAN', 'JSON'].includes(String(body.dataType || 'STRING').toUpperCase())
      ? String(body.dataType || 'STRING').toUpperCase()
      : 'STRING';
    const description = body.description ? String(body.description).trim() : null;
    const isSecret = Boolean(body.isSecret);

    const saved = await prisma.systemConfig.upsert({
      where: { schoolId_configKey: { schoolId, configKey } },
      update: {
        category,
        configValue,
        dataType,
        description,
        isSecret,
        updatedById: admin.id,
      },
      create: {
        schoolId,
        category,
        configKey,
        configValue,
        dataType,
        description,
        isSecret,
        updatedById: admin.id,
      },
    });

    await logAudit({
      schoolId,
      userId: admin.id,
      action: 'UPSERT_SYSTEM_CONFIG',
      module: 'SETTINGS',
      recordId: saved.id,
      newValue: JSON.stringify({ configKey, category, value: isSecret ? '[REDACTED]' : configValue }),
    });

    return apiOk({ config: saved });
  } catch (error) {
    return handleApiError(error, 'PUT /api/v1/system-config');
  }
}
