import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { logAudit } from '@/lib/audit';

const MODERATION_FLAG_WORDS = ['abuse', 'threat', 'harass', 'scam', 'idiot', 'stupid'];

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'COMMUNICATION', 'VIEW')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const [chatMessages, tickets, surveys] = await Promise.all([
      prisma.moderatedChatMessage.findMany({ orderBy: { createdAt: 'desc' }, take: 80 }),
      prisma.grievanceTicket.findMany({ orderBy: { createdAt: 'desc' }, take: 80 }),
      prisma.schoolSurvey.findMany({
        include: { responses: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const isModerator = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'].includes(user.role);
    const visibleChat = isModerator
      ? chatMessages
      : chatMessages.filter((m) => m.moderationStatus !== 'HIDDEN');

    return NextResponse.json({
      isModerator,
      chatMessages: visibleChat,
      tickets,
      surveys: surveys.map((s) => ({
        ...s,
        questions: JSON.parse(s.questionsJson || '[]'),
        responseCount: s.responses.length,
        avgRating:
          s.responses.length > 0
            ? Number(
                (s.responses.reduce((acc, r) => acc + r.rating, 0) / s.responses.length).toFixed(1)
              )
            : 0,
      })),
    });
  } catch (error) {
    console.error('[Grievances & Messaging GET]', error);
    return NextResponse.json({ error: 'Failed to load messaging and grievances' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action } = body;

    if (action === 'SEND_CHAT') {
      const { recipientName = 'Class Teacher (10-A)', studentContext = 'Aarav Sharma', messageBody } = body;
      if (!messageBody || !String(messageBody).trim()) {
        return NextResponse.json({ error: 'Message cannot be empty' }, { status: 400 });
      }
      const text = String(messageBody).trim();
      const hitWord = MODERATION_FLAG_WORDS.find((w) => text.toLowerCase().includes(w));
      const moderationStatus = hitWord ? 'FLAGGED' : 'APPROVED';

      const created = await prisma.moderatedChatMessage.create({
        data: {
          threadKey: `${user.id}-${recipientName.toLowerCase().replace(/\s+/g, '_')}`,
          senderId: user.id,
          senderName: `${user.firstName} ${user.lastName}`,
          senderRole: user.role,
          recipientName,
          studentContext,
          body: text,
          moderationStatus,
          moderationNote: hitWord ? `Rule auto-flagged keyword: "${hitWord}"` : null,
        },
      });

      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'SEND_PARENT_TEACHER_CHAT',
        module: 'COMMUNICATION',
        recordId: created.id,
        newValue: JSON.stringify({ recipientName, moderationStatus }),
      });

      return NextResponse.json({ success: true, message: created }, { status: 201 });
    }

    if (action === 'MODERATE_CHAT') {
      if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'].includes(user.role)) {
        return NextResponse.json({ error: 'Moderator privileges required' }, { status: 403 });
      }
      const { id, moderationStatus, moderationNote } = body;
      const updated = await prisma.moderatedChatMessage.update({
        where: { id },
        data: { moderationStatus, moderationNote: moderationNote || null },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: `MODERATE_CHAT_${moderationStatus}`,
        module: 'COMMUNICATION',
        recordId: id,
        newValue: JSON.stringify({ moderationStatus }),
      });
      return NextResponse.json({ success: true, message: updated });
    }

    if (action === 'CREATE_GRIEVANCE') {
      const { category = 'ACADEMICS', subject, description, priority = 'NORMAL', isAnonymous = false } = body;
      if (!subject || !description) {
        return NextResponse.json({ error: 'Subject and description are required' }, { status: 400 });
      }
      const created = await prisma.grievanceTicket.create({
        data: {
          ticketNo: `GRV-${Date.now().toString().slice(-6)}`,
          category,
          subject,
          description,
          priority,
          isAnonymous: Boolean(isAnonymous),
          submittedById: user.id,
          submittedBy: isAnonymous ? 'Anonymous Stakeholder' : `${user.firstName} ${user.lastName}`,
          status: 'OPEN',
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'CREATE_GRIEVANCE_TICKET',
        module: 'COMMUNICATION',
        recordId: created.id,
        newValue: JSON.stringify({ ticketNo: created.ticketNo, category, priority }),
      });
      return NextResponse.json({ success: true, ticket: created }, { status: 201 });
    }

    if (action === 'UPDATE_GRIEVANCE') {
      if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL'].includes(user.role)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const { id, status, assignedTo, resolutionNote } = body;
      const updated = await prisma.grievanceTicket.update({
        where: { id },
        data: {
          status,
          assignedTo: assignedTo || undefined,
          resolutionNote: resolutionNote || undefined,
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'UPDATE_GRIEVANCE_TICKET',
        module: 'COMMUNICATION',
        recordId: id,
        newValue: JSON.stringify({ status, assignedTo }),
      });
      return NextResponse.json({ success: true, ticket: updated });
    }

    if (action === 'CREATE_SURVEY') {
      if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(user.role)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const { title, description, questions = ['How satisfied are you with school communication?'], audience = 'PARENTS' } = body;
      if (!title) return NextResponse.json({ error: 'Survey title required' }, { status: 400 });
      const created = await prisma.schoolSurvey.create({
        data: {
          title,
          description: description || null,
          audience,
          questionsJson: JSON.stringify(
            questions.map((q: string, idx: number) => ({ id: `q${idx + 1}`, prompt: q, type: 'TEXT' }))
          ),
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'CREATE_SURVEY',
        module: 'COMMUNICATION',
        recordId: created.id,
        newValue: JSON.stringify({ title, audience }),
      });
      return NextResponse.json({ success: true, survey: created }, { status: 201 });
    }

    if (action === 'SUBMIT_SURVEY') {
      const { surveyId, answers = {}, rating = 5 } = body;
      if (!surveyId) return NextResponse.json({ error: 'surveyId required' }, { status: 400 });
      const saved = await prisma.surveyResponse.create({
        data: {
          surveyId,
          respondentId: user.id,
          respondentName: `${user.firstName} ${user.lastName}`,
          answersJson: JSON.stringify(answers),
          rating: Math.max(1, Math.min(5, Number(rating) || 5)),
        },
      });
      await logAudit({
        schoolId: user.schoolId,
        userId: user.id,
        action: 'SUBMIT_SURVEY_RESPONSE',
        module: 'COMMUNICATION',
        recordId: saved.id,
        newValue: JSON.stringify({ surveyId, rating: saved.rating }),
      });
      return NextResponse.json({ success: true, response: saved }, { status: 201 });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    console.error('[Grievances POST]', error);
    return NextResponse.json({ error: error.message || 'Action failed' }, { status: 500 });
  }
}
