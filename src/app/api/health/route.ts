import { NextResponse } from "next/server";
import { db } from "@/lib/engine/db";
import { schedulerState } from "@/lib/engine/scheduler";

export const dynamic = "force-dynamic";
/** Liveness + minimal readiness for hosting platforms. Reveals no content. */
export async function GET() {
  try {
    const row = db().prepare("SELECT COUNT(*) c FROM sources").get() as { c: number };
    return NextResponse.json({ ok: true, db: "ok", sources: row.c, scheduler: schedulerState().running ? "running" : "off" });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : "db error" }, { status: 503 });
  }
}
