import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const body = await request.json();

  if (!body.name || !body.email) {
    return NextResponse.json({ error: "Name and email are required." }, { status: 400 });
  }

  // MVP: persist to a database once the database provider is connected.
  console.log("Journey enquiry", { ...body, receivedAt: new Date().toISOString() });

  return NextResponse.json({
    success: true,
    message: "Your journey request has been received."
  });
}
