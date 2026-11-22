import { NextResponse } from "next/server";
import { z } from "zod";
import { setSourceEnabled, syncSourceRows } from "@/lib/engine/connectors";
import { sourceHealth } from "@/lib/engine/ingest";

export const dynamic = "force-dynamic";
export async function GET() { syncSourceRows(); return NextResponse.json(sourceHealth()); }
export async function PATCH(req: Request) {
  const p = z.object({ id: z.string(), enabled: z.boolean() }).safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  syncSourceRows();
  if (!setSourceEnabled(p.data.id, p.data.enabled)) return NextResponse.json({ error: "unknown source" }, { status: 404 });
  return NextResponse.json(sourceHealth());
}
