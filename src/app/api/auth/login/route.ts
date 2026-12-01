import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { verifyPassword, signToken, SessionUser, UserRole } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const identifier = body.email || body.usernameOrEmail || body.username;
    const password = body.password;

    if (!identifier || !password) {
      return NextResponse.json({ error: 'Email/Username and password are required' }, { status: 400 });
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: identifier },
          { username: identifier },
        ],
      },
      include: {
        studentProfile: true,
        teacherProfile: true,
        parentProfile: true,
        staffProfile: true,
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: 'Invalid credentials or inactive account' }, { status: 401 });
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const payload: SessionUser = {
      id: user.id,
      email: user.email,
      username: user.username,
      role: user.role as UserRole,
      firstName: user.firstName,
      lastName: user.lastName,
      schoolId: user.schoolId,
      studentProfileId: user.studentProfile?.id,
      teacherProfileId: user.teacherProfile?.id,
      parentProfileId: user.parentProfile?.id,
      staffProfileId: user.staffProfile?.id,
    };

    const token = signToken(payload);

    // Record login history & active session (non-blocking additive audit)
    try {
      const ua = req.headers.get('user-agent') || 'Web Browser';
      const ip = req.headers.get('x-forwarded-for') || '127.0.0.1';
      const deviceLabel = ua.includes('Edg')
        ? 'Microsoft Edge (Desktop)'
        : ua.includes('Chrome')
          ? 'Google Chrome (Desktop)'
          : ua.includes('Mobile')
            ? 'Mobile Browser'
            : 'Web Browser';
      await Promise.all([
        prisma.loginHistory.create({
          data: { userId: user.id, email: user.email, status: 'SUCCESS', ipAddress: ip, deviceLabel },
        }),
        prisma.userSession.create({
          data: { userId: user.id, deviceLabel, ipAddress: ip, userAgent: ua.slice(0, 200), isActive: true },
        }),
      ]);
    } catch {}

    const response = NextResponse.json({
      success: true,
      user: payload,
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
