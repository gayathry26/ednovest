import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import {
  ApiError,
  apiOk,
  assertInstitutionAccess,
  getInstitutionScope,
  handleApiError,
  requireAuth,
  requireEffectivePermission,
  validateRequiredString,
} from '@/lib/api/foundation';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const { strictSchoolWhere } = getInstitutionScope(user);

    const { searchParams } = new URL(req.url);
    const entityType = searchParams.get('entityType') || undefined;
    const entityId = searchParams.get('entityId') || undefined;

    const documents = await prisma.documentReference.findMany({
      where: {
        ...strictSchoolWhere,
        isArchived: false,
        ...(entityType ? { entityType: entityType.toUpperCase() } : {}),
        ...(entityId ? { entityId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return apiOk({ documents });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/documents');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const admin = await requireAuth();
    await requireEffectivePermission(admin, 'DOCUMENT_TEMPLATES', 'DELETE');

    const { searchParams } = new URL(req.url);
    const id = validateRequiredString(searchParams.get('id'), 'Document ID');

    const doc = await prisma.documentReference.findUnique({ where: { id } });
    if (!doc) throw new ApiError(404, 'NOT_FOUND', 'Document reference not found.');
    assertInstitutionAccess(admin, doc.schoolId);

    await prisma.documentReference.update({
      where: { id },
      data: { isArchived: true },
    });

    await logAudit({
      schoolId: admin.schoolId,
      userId: admin.id,
      action: 'ARCHIVE_DOCUMENT_REF',
      module: 'DOCUMENT_TEMPLATES',
      recordId: id,
      previousValue: doc.fileName,
    });

    return apiOk({ archived: true, id });
  } catch (error) {
    return handleApiError(error, 'DELETE /api/v1/documents');
  }
}
