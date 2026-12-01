import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { verifyPassword, signToken, SessionUser, UserRole } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const identifier = String(body.email || body.usernameOrEmail || body.username || '').trim();
    const password = String(body.password || '');

    if (!identifier || !password) {
      return NextResponse.json({ error: 'Email/Username and password are required' }, { status: 400 });
    }

    const ua = req.headers.get('user-agent') || 'Web Browser';
    const ip = req.headers.get('x-forwarded-for') || '127.0.0.1';
    const deviceLabel = ua.includes('Edg')
      ? 'Microsoft Edge (Desktop)'
      : ua.includes('Chrome')
        ? 'Google Chrome (Desktop)'
        : ua.includes('Mobile')
          ? 'Mobile Browser'
          : 'Web Browser';

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
      include: {
        studentProfile: { select: { id: true } },
        teacherProfile: { select: { id: true } },
        parentProfile: { select: { id: true } },
        staffProfile: { select: { id: true } },
      },
    });

    if (!user || !user.isActive) {
      await prisma.loginHistory
        .create({
          data: {
            userId: user?.id || null,
            email: identifier,
            status: 'FAILED',
            ipAddress: ip,
            deviceLabel,
          },
        })
        .catch(() => {});
      return NextResponse.json({ error: 'Invalid credentials or inactive account' }, { status: 401 });
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      await prisma.loginHistory
        .create({
          data: {
            userId: user.id,
            email: user.email,
            status: 'FAILED',
            ipAddress: ip,
            deviceLabel,
          },
        })
        .catch(() => {});
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    // Create DB-backed session first so sessionId is bound to the JWT (enables server-side revocation!)
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const [sessionRecord] = await prisma.$transaction([
      prisma.userSession.create({
        data: {
          userId: user.id,
          deviceLabel,
          ipAddress: ip,
          userAgent: ua.slice(0, 200),
          isActive: true,
          expiresAt,
        },
      }),
      prisma.loginHistory.create({
        data: {
          userId: user.id,
          email: user.email,
          status: 'SUCCESS',
          ipAddress: ip,
          deviceLabel,
        },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      }),
    ]);

    const payload: SessionUser = {
      id: user.id,
      email: user.email,
      username: user.username,
      role: user.role as UserRole,
      firstName: user.firstName,
      lastName: user.lastName,
      schoolId: user.schoolId,
      branchId: user.branchId,
      sessionId: sessionRecord.id,
      studentProfileId: user.studentProfile?.id,
      teacherProfileId: user.teacherProfile?.id,
      parentProfileId: user.parentProfile?.id,
      staffProfileId: user.staffProfile?.id,
    };

    const token = signToken(payload);

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'LOGIN',
      module: 'AUTH',
      recordId: sessionRecord.id,
      newValue: `Signed in from ${deviceLabel}`,
      ipAddress: ip,
    });

    const response = NextResponse.json({
      success: true,
      user: payload,
      sessionId: sessionRecord.id,
    });

    response.cookies.set('edvonest_session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (error: any) {
    console.error('[Login API Error]', error);
    const msg = String(error?.message || '');
    if (
      error?.code === 'P1001' ||
      msg.includes("Can't reach database server") ||
      msg.includes('ECONNREFUSED')
    ) {
      return NextResponse.json(
        { error: 'Database server is offline (localhost:3306). Please start MySQL and try again.' },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: 'An unexpected server error occurred during sign in. Please try again.' },
      { status: 500 }
    );
  }
}
