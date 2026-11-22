import { NextResponse } from "next/server";
import { startRefresh, getJob } from "@/lib/engine/ingest";
import { refreshStatus } from "@/lib/engine/payload";

export const dynamic = "force-dynamic";

/** POST: request a refresh. Returns immediately with a job id (202); duplicate requests join the running job. GET: current status / a job's progress. */
export async function POST() {
  const r = startRefresh("manual");
  return NextResponse.json({ ...r, job: getJob(r.jobId) }, { status: 202 });
}
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("job");
  if (id) { const j = getJob(id); return j ? NextResponse.json(j) : NextResponse.json({ error: "not found" }, { status: 404 }); }
  return NextResponse.json(refreshStatus());
}
