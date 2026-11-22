import { NextResponse } from "next/server";
import { getIntel } from "@/lib/engine/payload";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const mode = new URL(req.url).searchParams.get("mode") === "demo" ? "demo" : "live";
  return NextResponse.json(getIntel(mode));
}
