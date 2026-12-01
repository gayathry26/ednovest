import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { logAudit } from '@/lib/audit';
import { ingestBiometricPunchesAtomic } from '@/services/attendance.service';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'HR_MANAGER'];

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ALLOWED_ROLES.includes(user.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const limit = Math.min(100, Number(searchParams.get('limit') || 30));

    const recentLogs = await prisma.attendanceRecord.findMany({
      where: { source: { in: ['BIOMETRIC', 'RFID'] } },
      include: {
        student: { include: { user: { select: { firstName: true, lastName: true } } } },
        section: { include: { class: { select: { name: true } } } },
      },
      orderBy: { updatedAt: 'desc' },
      take: limit,
    });

    return NextResponse.json({
      logs: recentLogs.map((l) => ({
        id: l.id,
        date: l.date.toISOString().slice(0, 10),
        studentName: `${l.student.user.firstName} ${l.student.user.lastName}`,
        admissionNumber: l.student.admissionNumber,
        classSection: `${l.section.class.name}-${l.section.name}`,
        status: l.status,
        source: l.source,
        deviceId: l.biometricDeviceId || 'GATE-BIO-01',
        remarks: l.remarks,
        updatedAt: l.updatedAt,
      })),
    });
  } catch (error: any) {
    console.error('[GET /api/attendance/biometric]', error);
    return NextResponse.json({ error: error.message || 'Failed to load biometric logs' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ALLOWED_ROLES.includes(user.role)) {
      return NextResponse.json(
        { error: 'Forbidden: Only Admin, Principal, or HR Manager can ingest biometric/RFID logs.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const deviceId = String(body.deviceId || 'GATE-BIO-01').trim();
    const source = body.source === 'RFID' ? 'RFID' : 'BIOMETRIC';
    const dateStr = body.dateStr || new Date().toISOString().slice(0, 10);
    const lateCutoffTime = body.lateCutoffTime || '08:45';
    const punches = Array.isArray(body.punches) ? body.punches : [];

    if (punches.length === 0) {
      return NextResponse.json({ error: 'At least one biometric/RFID punch is required.' }, { status: 400 });
    }

    const summary = await ingestBiometricPunchesAtomic({
      deviceId,
      source,
      dateStr,
      lateCutoffTime,
      punches,
    });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'BIOMETRIC_PUNCH_INGEST',
      module: 'ATTENDANCE',
      newValue: JSON.stringify({
        deviceId,
        source,
        processed: summary.processed,
        matchedCount: summary.matchedCount,
        unmatchedCount: summary.unmatchedCount,
      }),
    });

    return NextResponse.json({ success: true, ...summary });
  } catch (error: any) {
    console.error('[POST /api/attendance/biometric]', error);
    return NextResponse.json({ error: error.message || 'Biometric ingestion failed' }, { status: 500 });
  }
}
