import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";

const types = ["TRANSPORT", "DRIVER", "ACCOMMODATION", "ACTIVITY", "OTHER"] as const;
const statuses = ["REQUESTED", "CONFIRMED", "COMPLETED", "CANCELLED"] as const;

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const bookingId = new URL(request.url).searchParams.get("bookingId");
    if (!bookingId) return NextResponse.json({ error: "Booking ID is required." }, { status: 400 });
    const assignments = await prisma.bookingAssignment.findMany({
      where: { bookingId },
      include: { supplier: true, vehicle: true, driver: true, accommodation: true, activity: true },
      orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
    });
    return NextResponse.json({ assignments });
  } catch (error) {
    console.error("Assignment list error", error);
    return NextResponse.json({ error: "Unable to load assignments." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.response) return auth.response;
  try {
    const body = await request.json();
    const bookingId = typeof body.bookingId === "string" ? body.bookingId : "";
    const type = types.includes(body.type) ? body.type : null;
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const supplierId = typeof body.supplierId === "string" && body.supplierId ? body.supplierId : undefined;
    const vehicleId = typeof body.vehicleId === "string" && body.vehicleId ? body.vehicleId : undefined;
    const driverId = typeof body.driverId === "string" && body.driverId ? body.driverId : undefined;
    const accommodationId = typeof body.accommodationId === "string" && body.accommodationId ? body.accommodationId : undefined;
    const activityId = typeof body.activityId === "string" && body.activityId ? body.activityId : undefined;
    if (!bookingId || !type || !title) return NextResponse.json({ error: "Booking, assignment type and title are required." }, { status: 400 });

    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });

    const [supplier, vehicle, driver, accommodation, activity] = await Promise.all([
      supplierId ? prisma.supplier.findUnique({ where: { id: supplierId } }) : null,
      vehicleId ? prisma.vehicle.findUnique({ where: { id: vehicleId } }) : null,
      driverId ? prisma.driver.findUnique({ where: { id: driverId } }) : null,
      accommodationId ? prisma.accommodation.findUnique({ where: { id: accommodationId } }) : null,
      activityId ? prisma.activity.findUnique({ where: { id: activityId } }) : null,
    ]);
    if ((supplierId && !supplier) || (vehicleId && !vehicle) || (driverId && !driver) || (accommodationId && !accommodation) || (activityId && !activity)) {
      return NextResponse.json({ error: "One or more selected resources were not found." }, { status: 404 });
    }

    const resourceSupplierIds = [vehicle?.supplierId, driver?.supplierId, accommodation?.supplierId, activity?.supplierId].filter(Boolean);
    if (supplierId && resourceSupplierIds.some((id) => id !== supplierId)) {
      return NextResponse.json({ error: "Selected resources must belong to the selected supplier." }, { status: 400 });
    }
    if (!supplierId && resourceSupplierIds.length > 0) {
      return NextResponse.json({ error: "A supplier is required when assigning supplier resources." }, { status: 400 });
    }

    const requestedStatus = statuses.includes(body.status) ? body.status : "REQUESTED";
    if (requestedStatus === "CONFIRMED" && !supplierId) {
      return NextResponse.json({ error: "A supplier is required before an assignment can be confirmed." }, { status: 409 });
    }

    const startDate = body.startDate ? new Date(body.startDate) : undefined;
    const endDate = body.endDate ? new Date(body.endDate) : undefined;
    if ((startDate && Number.isNaN(startDate.getTime())) || (endDate && Number.isNaN(endDate.getTime()))) {
      return NextResponse.json({ error: "Assignment dates must be valid." }, { status: 400 });
    }

    const assignment = await prisma.bookingAssignment.create({
      data: {
        bookingId, type, title, supplierId, vehicleId, driverId, accommodationId, activityId,
        status: requestedStatus,
        notes: typeof body.notes === "string" ? body.notes.trim() : undefined,
        startDate,
        endDate,
      },
      include: { supplier: true, vehicle: true, driver: true, accommodation: true, activity: true },
    });
    return NextResponse.json({ assignment }, { status: 201 });
  } catch (error) {
    console.error("Assignment creation error", error);
    return NextResponse.json({ error: "Unable to create assignment." }, { status: 500 });
  }
}
