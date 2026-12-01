import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import {
  ApiError,
  apiOk,
  getInstitutionScope,
  handleApiError,
  requireAuth,
  validateRequiredString,
} from '@/lib/api/foundation';
import { assertStudentAccess, getScopedStudentWhere } from '@/services/studentAccess.service';

const HOUSES = ['Emerald', 'Ruby', 'Sapphire', 'Topaz'];

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth();
    const studentWhere = await getScopedStudentWhere(user);
    const { searchParams } = new URL(req.url);
    const houseFilter = searchParams.get('house') || undefined;

    const [pointRecords, achievements, students] = await Promise.all([
      prisma.housePointRecord.findMany({
        where: {
          student: studentWhere,
          ...(houseFilter ? { house: houseFilter } : {}),
        },
        include: {
          student: {
            include: {
              user: { select: { firstName: true, lastName: true } },
              enrollments: {
                where: { status: 'ACTIVE' },
                include: { class: true, section: true },
                take: 1,
              },
            },
          },
        },
        orderBy: { awardedDate: 'desc' },
        take: 100,
      }),
      prisma.studentAchievement.findMany({
        where: { student: studentWhere },
        include: {
          student: {
            include: {
              user: { select: { firstName: true, lastName: true } },
            },
          },
        },
        orderBy: { achievementDate: 'desc' },
        take: 100,
      }),
      prisma.studentProfile.findMany({
        where: { ...studentWhere, isArchived: false },
        select: {
          id: true,
          admissionNumber: true,
          house: true,
          user: { select: { firstName: true, lastName: true } },
        },
        take: 200,
      }),
    ]);

    // Compute real house leaderboard totals across institution
    const allHouseSums = await prisma.housePointRecord.groupBy({
      by: ['house'],
      _sum: { points: true },
      _count: { id: true },
    });
    const sumMap = new Map(allHouseSums.map((h) => [h.house, { points: h._sum.points || 0, entries: h._count.id }]));

    const leaderboard = HOUSES.map((house) => ({
      house,
      totalPoints: sumMap.get(house)?.points || 0,
      entriesCount: sumMap.get(house)?.entries || 0,
      memberCount: students.filter((s) => (s.house || 'Emerald') === house).length,
    })).sort((a, b) => b.totalPoints - a.totalPoints);

    return apiOk({
      leaderboard,
      records: pointRecords,
      achievements,
      students: students.map((s) => ({
        id: s.id,
        admissionNumber: s.admissionNumber,
        name: `${s.user.firstName} ${s.user.lastName}`,
        house: s.house || 'Emerald',
      })),
      canAward: ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'CLASS_TEACHER', 'TEACHER'].includes(user.role),
    });
  } catch (error) {
    return handleApiError(error, 'GET /api/v1/house-points');
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'CLASS_TEACHER', 'TEACHER'].includes(user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Only faculty and admins can award house points or achievements.');
    }

    const body = await req.json();
    const studentId = validateRequiredString(body.studentId, 'Student');
    await assertStudentAccess(user, studentId);
    const { schoolId } = getInstitutionScope(user);

    const student = await prisma.studentProfile.findUnique({ where: { id: studentId } });
    if (!student) throw new ApiError(404, 'NOT_FOUND', 'Student not found.');

    const points = Number(body.points ?? 10);
    const house = String(body.house || student.house || 'Emerald').trim();
    const category = String(body.category || 'ACADEMIC').toUpperCase();
    const reason = validateRequiredString(body.reason || body.title, 'Reason / Title', 3, 250);
    const alsoAddAchievement = Boolean(body.alsoAddAchievement);

    const saved = await prisma.$transaction(async (tx) => {
      const hp = await tx.housePointRecord.create({
        data: {
          studentId,
          house,
          points,
          category,
          reason,
          awardedById: user.id,
        },
      });

      let ach = null;
      if (alsoAddAchievement) {
        ach = await tx.studentAchievement.create({
          data: {
            studentId,
            title: reason,
            category,
            achievementDate: new Date(),
            rankOrPosition: body.rankOrPosition || 'Merit Award',
            issuingAuthority: body.issuingAuthority || 'EdvoNest Academy',
            isVerified: true,
            verifiedByStaff: `${user.firstName} ${user.lastName}`,
          },
        });
      }

      return { housePoint: hp, achievement: ach };
    });

    await logAudit({
      schoolId,
      userId: user.id,
      action: 'AWARD_HOUSE_POINTS',
      module: 'STUDENT_PORTFOLIO',
      recordId: saved.housePoint.id,
      newValue: JSON.stringify({ studentId, house, points, category }),
    });

    return apiOk(saved, 201);
  } catch (error) {
    return handleApiError(error, 'POST /api/v1/house-points');
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuth();
    if (!['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(user.role)) {
      throw new ApiError(403, 'FORBIDDEN', 'Only Admin or Principal can remove house point records.');
    }
    const { searchParams } = new URL(req.url);
    const id = validateRequiredString(searchParams.get('id'), 'Record ID');
    await prisma.housePointRecord.delete({ where: { id } });
    return apiOk({ deleted: true, id });
  } catch (error) {
    return handleApiError(error, 'DELETE /api/v1/house-points');
  }
}
