import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireParentAccess } from '@/lib/parent-guard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/parent/children/[studentId]/transport
 * Returns assigned bus route, stop, timings, driver contact & GPS status (only if configured) for verified linked child.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const { studentId } = await params;
    const auth = await requireParentAccess(req, 'parent.transport.view', { studentId });
    if (auth.error) return auth.error;
    const { child } = auth;

    const assignment = await prisma.studentTransportAssignment.findUnique({
      where: { studentId: child!.id },
      include: {
        route: {
          include: {
            stops: { orderBy: { pickupTime: 'asc' } },
            vehicle: {
              include: {
                driverStaff: {
                  include: { user: { select: { firstName: true, lastName: true, phone: true } } },
                },
                busTrips: {
                  orderBy: { id: 'desc' },
                  take: 1,
                },
              },
            },
          },
        },
        stop: true,
      },
    });

    if (!assignment) {
      return NextResponse.json({
        child,
        assigned: false,
        transport: null,
      });
    }

    const vehicle = assignment.route.vehicle;
    const gpsEnabled = Boolean(vehicle?.gpsDeviceId);
    const latestTrip = vehicle?.busTrips?.[0] || null;

    return NextResponse.json({
      child,
      assigned: true,
      transport: {
        routeId: assignment.routeId,
        routeName: assignment.route.routeName,
        startPoint: assignment.route.startPoint,
        endPoint: assignment.route.endPoint,
        totalDistanceKm: assignment.route.totalDistanceKm,
        assignedStop: assignment.stop
          ? {
              stopName: assignment.stop.stopName,
              pickupTime: assignment.stop.pickupTime,
              dropTime: assignment.stop.dropTime,
              monthlyFee: assignment.stop.monthlyFee,
            }
          : null,
        stops: assignment.route.stops.map((st) => ({
          id: st.id,
          stopName: st.stopName,
          pickupTime: st.pickupTime,
          dropTime: st.dropTime,
        })),
        vehicle: vehicle
          ? {
              vehicleNumber: vehicle.vehicleNumber,
              model: vehicle.model,
              seatingCapacity: vehicle.seatingCapacity,
              gpsEnabled,
              gpsDeviceId: gpsEnabled ? vehicle.gpsDeviceId : null,
            }
          : null,
        driver: vehicle?.driverStaff?.user
          ? {
              name: `${vehicle.driverStaff.user.firstName} ${vehicle.driverStaff.user.lastName}`,
              phone: vehicle.driverStaff.user.phone || null,
            }
          : null,
        liveTracking: gpsEnabled
          ? {
              enabled: true,
              tripStatus: latestTrip?.status || 'SCHEDULED',
              tripType: latestTrip?.tripType || 'MORNING_PICKUP',
              lastUpdated: latestTrip?.startTime?.toISOString() || null,
            }
          : { enabled: false },
      },
    });
  } catch (error: any) {
    console.error('[GET /api/parent/children/[studentId]/transport]', error);
    return NextResponse.json({ error: error.message || 'Failed to load transport details' }, { status: 500 });
  }
}
