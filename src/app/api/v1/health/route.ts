import { prisma } from '@/lib/db';
import { apiOk, handleApiError } from '@/lib/api/foundation';

export async function GET() {
  try {
    const start = Date.now();
    const [schoolCount, activeYear] = await Promise.all([
      prisma.school.count(),
      prisma.academicYear.findFirst({ where: { isCurrent: true }, select: { id: true, name: true } }),
    ]);
    return apiOk({
      status: 'OK',
      dbLatencyMs: Date.now() - start,
      institutions: schoolCount,
      activeAcademicYear: activeYear?.name || null,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/health');
  }
}
