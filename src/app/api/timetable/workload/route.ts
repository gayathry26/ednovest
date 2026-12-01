import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { canAccessModule } from '@/lib/permissions';
import { getTeacherWorkloadMatrix } from '@/services/workload.service';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canAccessModule(user.role, 'ACADEMICS')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const academicYearId = searchParams.get('academicYearId') || undefined;

    const matrix = await getTeacherWorkloadMatrix(academicYearId);
    return NextResponse.json(matrix);
  } catch (error: any) {
    console.error('[GET /api/timetable/workload]', error);
    return NextResponse.json({ error: error.message || 'Failed to compute workload matrix' }, { status: 500 });
  }
}
