import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { SecureStorageService } from '@/lib/storage/secure-storage';
import { logAudit } from '@/lib/audit';
import path from 'path';
import fs from 'fs';

const storage = new SecureStorageService('./public/uploads', 10);

const ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const rawDataUrl = body.fileBase64 || body.imageBase64;
    const filename = String(body.filename || 'document.bin').replace(/[^a-zA-Z0-9._-]/g, '_');
    const entityType = String(body.entityType || (body.studentId ? 'STUDENT' : 'GENERAL')).toUpperCase();
    const entityId = body.entityId || body.studentId || null;
    const title = String(body.title || filename).trim();

    if (!rawDataUrl) {
      return NextResponse.json({ error: 'Missing fileBase64 or imageBase64 data' }, { status: 400 });
    }

    const matches = String(rawDataUrl).match(/^data:([A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
      return NextResponse.json({ error: 'Invalid base64 data URL format' }, { status: 400 });
    }

    const mimeType = matches[1];
    if (!ALLOWED_MIMES.has(mimeType)) {
      return NextResponse.json({ error: `Unsupported file type: ${mimeType}` }, { status: 400 });
    }

    const base64Data = matches[2];
    const buffer = Buffer.from(base64Data, 'base64');

    const uploadsDir = path.resolve(process.cwd(), './public/uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const schoolId = user.schoolId || 'edvonest-main-school';
    const stored = await storage.storeBuffer(buffer, filename, mimeType, schoolId);
    const publicUrl = `/uploads/${path.basename(stored.storagePath)}`;

    // Persist immutable DocumentReference in MySQL
    const docRef = await prisma.documentReference.create({
      data: {
        schoolId,
        entityType: entityType.slice(0, 40),
        entityId: entityId ? String(entityId).slice(0, 64) : null,
        title,
        fileName: filename,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        storageUrl: publicUrl,
        sha256Checksum: stored.sha256Checksum,
        uploadedById: user.id,
      },
    });

    await logAudit({
      schoolId,
      userId: user.id,
      action: 'UPLOAD_DOCUMENT',
      module: 'DOCUMENT_TEMPLATES',
      recordId: docRef.id,
      newValue: JSON.stringify({ fileName: filename, entityType, sizeBytes: stored.sizeBytes }),
    });

    return NextResponse.json({
      success: true,
      documentId: docRef.id,
      url: publicUrl,
      sizeBytes: stored.sizeBytes,
      mimeType: stored.mimeType,
      checksum: stored.sha256Checksum,
      document: docRef,
    });
  } catch (err: any) {
    console.error('Upload error:', err);
    return NextResponse.json({ error: err.message || 'File upload failed' }, { status: 500 });
  }
}
