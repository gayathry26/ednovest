import { prisma } from '@/lib/db';

export type DeliveryChannel = 'IN_APP' | 'PUSH' | 'SMS' | 'WHATSAPP' | 'EMAIL';
export type EventTriggerType =
  | 'ABSENT'
  | 'FEE_DUE'
  | 'FEE_PAID'
  | 'RESULT_PUBLISHED'
  | 'HOMEWORK_DUE'
  | 'CIRCULAR'
  | 'BUS_DELAY';

export interface ChannelDispatchPayload {
  to: string;
  title: string;
  body: string;
  language: 'en' | 'ta';
}

export interface ChannelAdapterResult {
  ok: boolean;
  provider: string;
  providerRef?: string;
  error?: string;
}

export interface NotificationChannelAdapter {
  readonly channel: DeliveryChannel;
  send(payload: ChannelDispatchPayload): Promise<ChannelAdapterResult>;
}

// Mock / Sandbox adapters reading optional .env provider keys
class MockSmsAdapter implements NotificationChannelAdapter {
  readonly channel: DeliveryChannel = 'SMS';
  async send(payload: ChannelDispatchPayload): Promise<ChannelAdapterResult> {
    const provider = process.env.SMS_PROVIDER || 'MOCK_SANDBOX_SMS';
    if (!payload.to) return { ok: false, provider, error: 'Missing recipient phone number' };
    return { ok: true, provider, providerRef: `MOCK-SMS-${Date.now().toString().slice(-6)}` };
  }
}

class MockWhatsAppAdapter implements NotificationChannelAdapter {
  readonly channel: DeliveryChannel = 'WHATSAPP';
  async send(payload: ChannelDispatchPayload): Promise<ChannelAdapterResult> {
    const provider = process.env.WHATSAPP_PROVIDER || 'MOCK_SANDBOX_WHATSAPP';
    if (!payload.to) return { ok: false, provider, error: 'Missing WhatsApp phone number' };
    return { ok: true, provider, providerRef: `MOCK-WA-${Date.now().toString().slice(-6)}` };
  }
}

class MockEmailAdapter implements NotificationChannelAdapter {
  readonly channel: DeliveryChannel = 'EMAIL';
  async send(payload: ChannelDispatchPayload): Promise<ChannelAdapterResult> {
    const provider = process.env.SMTP_HOST || 'MOCK_SANDBOX_SMTP';
    if (!payload.to) return { ok: false, provider, error: 'Missing recipient email address' };
    return { ok: true, provider, providerRef: `MOCK-EMAIL-${Date.now().toString().slice(-6)}` };
  }
}

class MockPushAdapter implements NotificationChannelAdapter {
  readonly channel: DeliveryChannel = 'PUSH';
  async send(payload: ChannelDispatchPayload): Promise<ChannelAdapterResult> {
    const provider = process.env.VAPID_PUBLIC_KEY ? 'WEB_PUSH_VAPID' : 'MOCK_SANDBOX_PUSH';
    return { ok: true, provider, providerRef: `MOCK-PUSH-${Date.now().toString().slice(-6)}` };
  }
}

const ADAPTERS: Record<Exclude<DeliveryChannel, 'IN_APP'>, NotificationChannelAdapter> = {
  SMS: new MockSmsAdapter(),
  WHATSAPP: new MockWhatsAppAdapter(),
  EMAIL: new MockEmailAdapter(),
  PUSH: new MockPushAdapter(),
};

export function interpolateTemplate(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    return variables[key] !== undefined ? String(variables[key]) : `{{${key}}}`;
  });
}

export function isWithinQuietHours(hour: number, quietStartHour: number, quietEndHour: number): boolean {
  if (quietStartHour === quietEndHour) return false;
  if (quietStartHour > quietEndHour) {
    // e.g. 21:00 to 07:00 wraps past midnight
    return hour >= quietStartHour || hour < quietEndHour;
  }
  return hour >= quietStartHour && hour < quietEndHour;
}

export async function dispatchTemplatedNotification({
  templateKey,
  userId,
  recipientAddress,
  language = 'en',
  variables = {},
  channels,
  ignoreQuietHours = false,
}: {
  templateKey: string;
  userId: string;
  recipientAddress: string;
  language?: 'en' | 'ta';
  variables?: Record<string, string>;
  channels?: DeliveryChannel[];
  ignoreQuietHours?: boolean;
}) {
  const template = await prisma.notificationTemplate.findUnique({ where: { templateKey } });
  if (!template || !template.isActive) {
    throw new Error(`Notification template '${templateKey}' not found or inactive.`);
  }

  const pref = await prisma.notificationPreference.findFirst();
  const currentHour = new Date().getHours();
  const quiet =
    !ignoreQuietHours &&
    template.quietHoursRespect &&
    pref &&
    isWithinQuietHours(currentHour, pref.quietStartHour, pref.quietEndHour);

  const rawTitle = language === 'ta' && template.titleTemplateTa ? template.titleTemplateTa : template.titleTemplate;
  const rawBody = language === 'ta' && template.bodyTemplateTa ? template.bodyTemplateTa : template.bodyTemplate;
  const title = interpolateTemplate(rawTitle, variables);
  const body = interpolateTemplate(rawBody, variables);

  const targetChannels: DeliveryChannel[] =
    channels && channels.length > 0 ? channels : [template.defaultChannel as DeliveryChannel];

  const logs = [];

  for (const ch of targetChannels) {
    if (ch === 'IN_APP') {
      await prisma.notification.create({
        data: {
          userId,
          title,
          message: body,
          type: template.eventTrigger,
          isRead: false,
        },
      });
      const log = await prisma.notificationDeliveryLog.create({
        data: {
          userId,
          templateKey,
          notificationType: template.eventTrigger,
          channel: 'IN_APP',
          language,
          recipientAddress: recipientAddress || 'in-app',
          messageBody: `${title} — ${body}`,
          status: 'DELIVERED',
          providerRef: `INAPP-${Date.now().toString().slice(-6)}`,
        },
      });
      logs.push(log);
      continue;
    }

    if (quiet) {
      const log = await prisma.notificationDeliveryLog.create({
        data: {
          userId,
          templateKey,
          notificationType: template.eventTrigger,
          channel: ch,
          language,
          recipientAddress,
          messageBody: `${title} — ${body}`,
          status: 'DEFERRED_QUIET_HOURS',
          lastError: `Deferred during quiet hours (${pref?.quietStartHour}:00–${pref?.quietEndHour}:00)`,
        },
      });
      logs.push(log);
      continue;
    }

    const adapter = ADAPTERS[ch];
    const result = await adapter.send({ to: recipientAddress, title, body, language });
    const log = await prisma.notificationDeliveryLog.create({
      data: {
        userId,
        templateKey,
        notificationType: template.eventTrigger,
        channel: ch,
        language,
        recipientAddress,
        messageBody: `${title} — ${body}`,
        status: result.ok ? 'DELIVERED' : 'FAILED',
        providerRef: result.providerRef,
        lastError: result.error || null,
      },
    });
    logs.push(log);
  }

  return { title, body, logs };
}

export async function retryDeliveryLog(logId: string) {
  const existing = await prisma.notificationDeliveryLog.findUnique({ where: { id: logId } });
  if (!existing) throw new Error('Delivery log not found');

  const ch = existing.channel as DeliveryChannel;
  let ok = true;
  let providerRef = `RETRY-${Date.now().toString().slice(-6)}`;
  let lastError: string | null = null;

  if (ch !== 'IN_APP' && ADAPTERS[ch]) {
    const res = await ADAPTERS[ch].send({
      to: existing.recipientAddress,
      title: existing.notificationType,
      body: existing.messageBody,
      language: (existing.language as 'en' | 'ta') || 'en',
    });
    ok = res.ok;
    providerRef = res.providerRef || providerRef;
    lastError = res.error || null;
  }

  return prisma.notificationDeliveryLog.update({
    where: { id: logId },
    data: {
      status: ok ? 'DELIVERED' : 'FAILED',
      retryCount: existing.retryCount + 1,
      providerRef,
      lastError,
      deliveredAt: new Date(),
    },
  });
}
