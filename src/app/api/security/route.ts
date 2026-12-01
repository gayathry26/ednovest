import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { logAudit } from '@/lib/audit';
import {
  maskAadhaar,
  maskPhone,
  generateMockTotpSecret,
  verifyMockTotpCode,
} from '@/lib/security/masking';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'SECURITY_PRIVACY', 'VIEW')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const [dbUser, consents, retentionPolicies, sessions, loginHistory] = await Promise.all([
      prisma.user.findUnique({
        where: { id: user.id },
        select: { id: true, email: true, twoFactorEnabled: true, twoFactorSecret: true },
      }),
      prisma.privacyConsentRecord.findMany({ orderBy: { updatedAt: 'desc' }, take: 100 }),
      prisma.dataRetentionPolicy.findMany({ orderBy: { moduleName: 'asc' } }),
      prisma.userSession.findMany({ orderBy: { lastActiveAt: 'desc' }, take: 30 }),
      prisma.loginHistory.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
    ]);

    const maskedConsents = consents.map((c) => ({
      ...c,
      maskedPhone: maskPhone(c.parentPhone),
      sampleMaskedAadhaar: maskAadhaar(`42189934${c.id.slice(-4)}`),
    }));

    return NextResponse.json({
      twoFactorEnabled: dbUser?.twoFactorEnabled || false,
      consents: maskedConsents,
      retentionPolicies,
      sessions,
      loginHistory,
    });
  } catch (error) {
    console.error('[Security GET]', error);
    return NextResponse.json({ error: 'Failed to load security console' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'SECURITY_PRIVACY', 'EDIT')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const { action } = body;

    if (action === 'CREATE_CONSENT') {
      const { studentName, parentName, parentPhone, purpose, status = 'GRANTED', notes } = body;
      if (!studentName || !parentName || !purpose) {
        return NextResponse.json({ error: 'Student name, parent name, and purpose are required' }, { status: 400 });
      }
      const created = await prisma.privacyConsentRecord.create({
        data: {
          studentName,
          parentName,
          parentPhone: parentPhone || null,
          purpose,
          status,
          notes: notes || null,
          grantedAt: status === 'GRANTED' ? new Date() : null,
          revokedAt: status === 'REVOKED' || status === 'OPTED_OUT' ? new Date() : null,
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'CREATE_DPDP_CONSENT',
        module: 'SECURITY_PRIVACY',
        recordId: created.id,
        newValue: JSON.stringify({ studentName, purpose, status }),
      });
      return NextResponse.json({ success: true, consent: created }, { status: 201 });
    }

    if (action === 'UPDATE_CONSENT') {
      const { id, status } = body;
      if (!id || !status) return NextResponse.json({ error: 'id and status required' }, { status: 400 });
      const updated = await prisma.privacyConsentRecord.update({
        where: { id },
        data: {
          status,
          grantedAt: status === 'GRANTED' ? new Date() : undefined,
          revokedAt: status === 'REVOKED' || status === 'OPTED_OUT' ? new Date() : null,
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'UPDATE_DPDP_CONSENT',
        module: 'SECURITY_PRIVACY',
        recordId: updated.id,
        newValue: JSON.stringify({ status }),
      });
      return NextResponse.json({ success: true, consent: updated });
    }

    if (action === 'SAVE_RETENTION') {
      const { moduleName, retentionDays, autoMaskFields, autoArchive } = body;
      if (!moduleName) return NextResponse.json({ error: 'moduleName required' }, { status: 400 });
      const saved = await prisma.dataRetentionPolicy.upsert({
        where: { moduleName },
        update: {
          retentionDays: Math.max(30, Number(retentionDays) || 1825),
          autoMaskFields: String(autoMaskFields || 'aadhaar,phone'),
          autoArchive: Boolean(autoArchive),
        },
        create: {
          moduleName,
          retentionDays: Math.max(30, Number(retentionDays) || 1825),
          autoMaskFields: String(autoMaskFields || 'aadhaar,phone'),
          autoArchive: Boolean(autoArchive),
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'UPDATE_RETENTION_POLICY',
        module: 'SECURITY_PRIVACY',
        recordId: saved.id,
        newValue: JSON.stringify(saved),
      });
      return NextResponse.json({ success: true, policy: saved });
    }

    if (action === 'TOGGLE_2FA') {
      const { enable, verificationCode } = body;
      if (enable) {
        if (!verificationCode || !verifyMockTotpCode(String(verificationCode))) {
          return NextResponse.json({ error: 'Enter valid 6-digit verification code (sandbox: 123456)' }, { status: 400 });
        }
      }
      const secret = enable ? generateMockTotpSecret() : null;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          twoFactorEnabled: Boolean(enable),
          twoFactorSecret: secret,
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: enable ? 'ENABLE_ADMIN_2FA' : 'DISABLE_ADMIN_2FA',
        module: 'SECURITY_PRIVACY',
        recordId: user.id,
        newValue: JSON.stringify({ twoFactorEnabled: Boolean(enable) }),
      });
      return NextResponse.json({ success: true, twoFactorEnabled: Boolean(enable), sandboxSecret: secret });
    }

    if (action === 'REVOKE_SESSION') {
      const { sessionId } = body;
      if (!sessionId) return NextResponse.json({ error: 'sessionId required' }, { status: 400 });
      await prisma.userSession.update({
        where: { id: sessionId },
        data: { isActive: false },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'REVOKE_USER_SESSION',
        module: 'SECURITY_PRIVACY',
        recordId: sessionId,
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'REVEAL_PII') {
      const { consentId } = body;
      if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(user.role)) {
        return NextResponse.json({ error: 'Only administrators can reveal masked PII' }, { status: 403 });
      }
      const record = await prisma.privacyConsentRecord.findUnique({ where: { id: consentId } });
      if (!record) return NextResponse.json({ error: 'Record not found' }, { status: 404 });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'REVEAL_MASKED_PII',
        module: 'SECURITY_PRIVACY',
        recordId: consentId,
        newValue: JSON.stringify({ studentName: record.studentName, purpose: record.purpose }),
      });
      return NextResponse.json({ success: true, unmaskedPhone: record.parentPhone || 'Not Provided' });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    console.error('[Security POST]', error);
    return NextResponse.json({ error: error.message || 'Security update failed' }, { status: 500 });
  }
}
