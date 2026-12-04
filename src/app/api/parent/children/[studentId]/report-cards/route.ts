import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireParentAccess } from '@/lib/parent-guard';
import { jsPDF } from 'jspdf';

export const dynamic = 'force-dynamic';

/**
 * GET /api/parent/children/[studentId]/report-cards
 * - Default: Returns ONLY published report cards for the verified linked child.
 * - With ?downloadId=<reportCardId>: Verifies child ownership & publication, increments downloadCount,
 *   and streams an official A4 PDF report card (`application/pdf`).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const { studentId } = await params;
    const auth = await requireParentAccess(req, 'parent.report_cards.view', { studentId });
    if (auth.error) return auth.error;
    const { ctx, child } = auth;

    const { searchParams } = new URL(req.url);
    const downloadId = searchParams.get('downloadId');

    if (downloadId) {
      const pub = await prisma.reportCardPublication.findFirst({
        where: {
          reportCardId: downloadId,
          studentId: child!.id,
          isRevoked: false,
          parentVisible: true,
        },
        include: {
          exam: { select: { name: true, term: true } },
          reportCard: {
            include: {
              academicYear: { select: { name: true } },
              class: { select: { name: true } },
              section: { select: { name: true } },
              subjects: { orderBy: { subjectName: 'asc' } },
            },
          },
        },
      });

      if (!pub) {
        return NextResponse.json(
          { error: 'Forbidden: Published report card not found for your linked child.' },
          { status: 403 }
        );
      }

      await prisma.reportCardPublication.update({
        where: { id: pub.id },
        data: { downloadCount: { increment: 1 } },
      });

      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      doc.setFontSize(18);
      doc.text('EDVONEST SCHOOL ERP - OFFICIAL PROGRESS REPORT CARD', 40, 50);
      doc.setFontSize(11);
      doc.text(`Student: ${child!.fullName}   |   Adm #: ${child!.admissionNumber}`, 40, 80);
      doc.text(
        `Class: ${pub.reportCard.class.name} - Section ${pub.reportCard.section.name}   |   Session: ${pub.reportCard.academicYear.name}`,
        40,
        98
      );
      doc.text(
        `Examination: ${pub.exam.name} (${pub.exam.term || 'Term'})   |   Board: ${pub.reportCard.board}`,
        40,
        116
      );

      let y = 152;
      doc.setFontSize(10);
      doc.text('Subject', 40, y);
      doc.text('Max', 280, y);
      doc.text('Obtained', 340, y);
      doc.text('Grade', 420, y);
      doc.text('Result', 480, y);
      y += 18;

      for (const sr of pub.reportCard.subjects) {
        doc.text(String(sr.subjectName), 40, y);
        doc.text(String(sr.maxMarks), 280, y);
        doc.text(String(sr.obtainedMarks ?? '-'), 340, y);
        doc.text(String(sr.grade || '-'), 420, y);
        doc.text(sr.isPassed === false ? 'FAIL' : 'PASS', 480, y);
        y += 18;
      }

      y += 14;
      doc.setFontSize(11);
      doc.text(
        `Total: ${pub.reportCard.totalObtainedMarks}/${pub.reportCard.totalMaxMarks}  |  Percentage: ${pub.reportCard.percentage}%  |  Grade: ${pub.reportCard.overallGrade}  |  Status: ${pub.reportCard.resultStatus}`,
        40,
        y
      );

      const pdfBuffer = Buffer.from(doc.output('arraybuffer'));
      return new NextResponse(pdfBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="ReportCard_${child!.admissionNumber}_${pub.exam.name.replace(/\s+/g, '_')}.pdf"`,
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    const publications = await prisma.reportCardPublication.findMany({
      where: {
        studentId: child!.id,
        isRevoked: false,
        parentVisible: true,
      },
      include: {
        exam: { select: { id: true, name: true, term: true } },
        reportCard: {
          include: {
            academicYear: { select: { id: true, name: true } },
            class: { select: { id: true, name: true } },
            section: { select: { id: true, name: true } },
            subjects: { orderBy: { subjectName: 'asc' } },
          },
        },
      },
      orderBy: { publishedAt: 'desc' },
    });

    return NextResponse.json({
      child,
      reportCards: publications.map((p) => ({
        publicationId: p.id,
        reportCardId: p.reportCardId,
        examId: p.examId,
        examName: p.exam.name,
        term: p.exam.term,
        academicYear: p.reportCard.academicYear.name,
        className: p.reportCard.class.name,
        sectionName: p.reportCard.section.name,
        board: p.reportCard.board,
        version: p.reportCard.version,
        totalObtainedMarks: p.reportCard.totalObtainedMarks,
        totalMaxMarks: p.reportCard.totalMaxMarks,
        percentage: p.reportCard.percentage,
        overallGrade: p.reportCard.overallGrade,
        resultStatus: p.reportCard.resultStatus,
        classRank: p.reportCard.classRank,
        attendancePercent: p.reportCard.attendancePercent,
        teacherRemarks: (p.reportCard as any).classTeacherRemark || null,
        principalRemarks: (p.reportCard as any).principalRemark || null,
        publishedAt: p.publishedAt.toISOString(),
        downloadCount: p.downloadCount,
        downloadUrl: `/api/parent/children/${child!.id}/report-cards?downloadId=${p.reportCardId}`,
        subjects: p.reportCard.subjects.map((sr) => ({
          subjectName: sr.subjectName,
          subjectCode: sr.subjectCode,
          maxMarks: sr.maxMarks,
          obtainedMarks: sr.obtainedMarks,
          percentage: sr.percentage,
          grade: sr.grade,
          isPassed: sr.isPassed,
        })),
      })),
    });
  } catch (error: any) {
    console.error('[GET /api/parent/children/[studentId]/report-cards]', error);
    return NextResponse.json({ error: error.message || 'Failed to load child report cards' }, { status: 500 });
  }
}
