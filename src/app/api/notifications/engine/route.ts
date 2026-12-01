import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { logAudit } from '@/lib/audit';
import {
  dispatchTemplatedNotification,
  retryDeliveryLog,
  DeliveryChannel,
} from '@/lib/notifications/adapters';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'NOTIFICATIONS_ENGINE', 'VIEW')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const [templates, logs, preference, parents] = await Promise.all([
      prisma.notificationTemplate.findMany({ orderBy: { eventTrigger: 'asc' } }),
      prisma.notificationDeliveryLog.findMany({ orderBy: { deliveredAt: 'desc' }, take: 100 }),
      prisma.notificationPreference.findFirst(),
      prisma.user.findMany({
        where: { role: 'PARENT' },
        select: { id: true, firstName: true, lastName: true, phone: true, email: true, preferredLanguage: true },
        take: 25,
      }),
    ]);

    return NextResponse.json({
      templates,
      logs,
      preference: preference || {
        quietStartHour: 21,
        quietEndHour: 7,
        smsEnabled: true,
        whatsappEnabled: true,
        emailEnabled: true,
        pushEnabled: true,
        defaultLang: 'en',
      },
      parents,
    });
  } catch (error: any) {
    console.error('[Notifications Engine GET]', error);
    return NextResponse.json({ error: 'Failed to load notification engine data' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'NOTIFICATIONS_ENGINE', 'CREATE')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const { action } = body;

    if (action === 'CREATE_TEMPLATE' || action === 'UPDATE_TEMPLATE') {
      const {
        id,
        templateKey,
        eventTrigger,
        titleTemplate,
        bodyTemplate,
        titleTemplateTa,
        bodyTemplateTa,
        defaultChannel,
        variables,
        quietHoursRespect = true,
      } = body;

      if (!templateKey || !titleTemplate || !bodyTemplate) {
        return NextResponse.json({ error: 'Template key, title, and body are required' }, { status: 400 });
      }

      const data = {
        templateKey: String(templateKey).trim().toUpperCase(),
        eventTrigger: eventTrigger || 'CIRCULAR',
        titleTemplate,
        bodyTemplate,
        titleTemplateTa: titleTemplateTa || null,
        bodyTemplateTa: bodyTemplateTa || null,
        defaultChannel: defaultChannel || 'IN_APP',
        variablesJson: JSON.stringify(Array.isArray(variables) ? variables : ['studentName', 'date']),
        quietHoursRespect: Boolean(quietHoursRespect),
      };

      const saved = id
        ? await prisma.notificationTemplate.update({ where: { id }, data })
        : await prisma.notificationTemplate.upsert({
            where: { templateKey: data.templateKey },
            update: data,
            create: data,
          });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: id ? 'UPDATE_NOTIFICATION_TEMPLATE' : 'CREATE_NOTIFICATION_TEMPLATE',
        module: 'NOTIFICATIONS_ENGINE',
        recordId: saved.id,
        newValue: JSON.stringify({ templateKey: saved.templateKey, eventTrigger: saved.eventTrigger }),
      });

      return NextResponse.json({ success: true, template: saved });
    }

    if (action === 'DISPATCH_TEST') {
      const { templateKey, recipientAddress, language = 'en', channels = ['IN_APP', 'SMS'], variables = {}, ignoreQuietHours = false } = body;
      const result = await dispatchTemplatedNotification({
        templateKey,
        userId: user.id,
        recipientAddress: recipientAddress || '+91 98401 23456',
        language: language === 'ta' ? 'ta' : 'en',
        channels: channels as DeliveryChannel[],
        variables,
        ignoreQuietHours: Boolean(ignoreQuietHours),
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'DISPATCH_NOTIFICATION',
        module: 'NOTIFICATIONS_ENGINE',
        newValue: JSON.stringify({ templateKey, channels, language, count: result.logs.length }),
      });

      return NextResponse.json({ success: true, ...result });
    }

    if (action === 'RETRY_LOG') {
      const { logId } = body;
      if (!logId) return NextResponse.json({ error: 'logId required' }, { status: 400 });
      const updated = await retryDeliveryLog(logId);

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'RETRY_NOTIFICATION',
        module: 'NOTIFICATIONS_ENGINE',
        recordId: updated.id,
        newValue: JSON.stringify({ status: updated.status, retryCount: updated.retryCount }),
      });

      return NextResponse.json({ success: true, log: updated });
    }

    if (action === 'SAVE_PREFERENCES') {
      const schoolId = user.schoolId || 'edvonest-main-school';
      const pref = await prisma.notificationPreference.upsert({
        where: { schoolId },
        update: {
          quietStartHour: Number(body.quietStartHour ?? 21),
          quietEndHour: Number(body.quietEndHour ?? 7),
          smsEnabled: Boolean(body.smsEnabled ?? true),
          whatsappEnabled: Boolean(body.whatsappEnabled ?? true),
          emailEnabled: Boolean(body.emailEnabled ?? true),
          pushEnabled: Boolean(body.pushEnabled ?? true),
          defaultLang: body.defaultLang === 'ta' ? 'ta' : 'en',
        },
        create: {
          schoolId,
          quietStartHour: Number(body.quietStartHour ?? 21),
          quietEndHour: Number(body.quietEndHour ?? 7),
          smsEnabled: Boolean(body.smsEnabled ?? true),
          whatsappEnabled: Boolean(body.whatsappEnabled ?? true),
          emailEnabled: Boolean(body.emailEnabled ?? true),
          pushEnabled: Boolean(body.pushEnabled ?? true),
          defaultLang: body.defaultLang === 'ta' ? 'ta' : 'en',
        },
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'UPDATE_NOTIFICATION_PREFERENCES',
        module: 'NOTIFICATIONS_ENGINE',
        recordId: pref.id,
        newValue: JSON.stringify(pref),
      });

      return NextResponse.json({ success: true, preference: pref });
    }

    if (action === 'SET_PARENT_LANGUAGE') {
      const { parentUserId, preferredLanguage } = body;
      const lang = preferredLanguage === 'ta' ? 'ta' : 'en';
      await prisma.user.update({
        where: { id: parentUserId },
        data: { preferredLanguage: lang },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'UPDATE_PARENT_LANGUAGE',
        module: 'NOTIFICATIONS_ENGINE',
        recordId: parentUserId,
        newValue: JSON.stringify({ preferredLanguage: lang }),
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    console.error('[Notifications Engine POST]', error);
    return NextResponse.json({ error: error.message || 'Action failed' }, { status: 500 });
  }
}
