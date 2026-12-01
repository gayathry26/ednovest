import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions';
import { logAudit } from '@/lib/audit';

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'DOCUMENT_TEMPLATES', 'VIEW')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const category = req.nextUrl.searchParams.get('category') || undefined;
    const board = req.nextUrl.searchParams.get('board') || undefined;

    const templates = await prisma.documentTemplate.findMany({
      where: {
        ...(category && category !== 'ALL' ? { category } : {}),
        ...(board && board !== 'ALL' ? { board } : {}),
      },
      orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
    });

    return NextResponse.json({ templates });
  } catch (error) {
    console.error('[Document Templates GET]', error);
    return NextResponse.json({ error: 'Failed to load document templates' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'DOCUMENT_TEMPLATES', 'CREATE')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const { id, code, name, category, board, headerHtml, bodyHtml, footerHtml, isDefault } = body;

    if (!code || !name || !category || !bodyHtml) {
      return NextResponse.json({ error: 'Code, name, category, and body content are required' }, { status: 400 });
    }

    const data = {
      code: String(code).trim().toUpperCase(),
      name: String(name).trim(),
      category: String(category).toUpperCase(),
      board: String(board || 'CBSE').toUpperCase(),
      headerHtml: String(headerHtml || '<h2>{{schoolName}}</h2><p>{{schoolAddress}}</p>'),
      bodyHtml: String(bodyHtml),
      footerHtml: String(footerHtml || 'Authorized Signatory • {{principalName}} • {{issueDate}}'),
      isDefault: Boolean(isDefault),
      isActive: true,
    };

    const saved = id
      ? await prisma.documentTemplate.update({ where: { id }, data })
      : await prisma.documentTemplate.upsert({
          where: { code: data.code },
          update: data,
          create: data,
        });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: id ? 'UPDATE_DOCUMENT_TEMPLATE' : 'CREATE_DOCUMENT_TEMPLATE',
      module: 'DOCUMENT_TEMPLATES',
      recordId: saved.id,
      newValue: JSON.stringify({ code: saved.code, category: saved.category, board: saved.board }),
    });

    return NextResponse.json({ success: true, template: saved }, { status: id ? 200 : 201 });
  } catch (error: any) {
    console.error('[Document Templates POST]', error);
    return NextResponse.json({ error: error.message || 'Failed to save template' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!hasPermission(user, 'DOCUMENT_TEMPLATES', 'DELETE')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const id = req.nextUrl.searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Template ID required' }, { status: 400 });

    const existing = await prisma.documentTemplate.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: 'Template not found' }, { status: 404 });

    await prisma.documentTemplate.delete({ where: { id } });

    await logAudit({
      schoolId: user.schoolId,
      userId: user.id,
      action: 'DELETE_DOCUMENT_TEMPLATE',
      module: 'DOCUMENT_TEMPLATES',
      recordId: id,
      previousValue: JSON.stringify({ code: existing.code, name: existing.name }),
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Document Templates DELETE]', error);
    return NextResponse.json({ error: error.message || 'Delete failed' }, { status: 500 });
  }
}
