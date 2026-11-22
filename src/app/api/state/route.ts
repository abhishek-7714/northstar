import { NextResponse } from "next/server";
import { z } from "zod";
import { SERVER_ONLY_ACTIONS, type Action } from "@/lib/state";
import { applyAction, loadState } from "@/lib/server-state";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await loadState());
}

// Light structural validation: the reducer is the source of truth for semantics.
const ActionSchema = z.object({ type: z.string() }).passthrough();

export async function POST(req: Request) {
  const parsed = ActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  if (SERVER_ONLY_ACTIONS.includes(parsed.data.type as Action["type"])) return NextResponse.json({ error: "Not permitted from the browser" }, { status: 403 });
  return NextResponse.json(await applyAction(parsed.data as unknown as Action));
}
