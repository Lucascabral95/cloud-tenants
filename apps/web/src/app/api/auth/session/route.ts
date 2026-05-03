import { NextResponse, type NextRequest } from "next/server";
import type { Session } from "@/features/auth/types";
import { demoSession } from "@/shared/api/demo-data";
import { gatewayFetch, getToken, isDemoToken, readJson } from "../../_lib/gateway";

type GatewayMeResponse = Omit<Session, "source">;

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return NextResponse.json(null);
  }

  if (isDemoToken(token)) {
    return NextResponse.json(demoSession);
  }

  try {
    const gatewayResponse = await gatewayFetch("/me", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (!gatewayResponse.ok) {
      return NextResponse.json(null);
    }

    const session = await readJson<GatewayMeResponse>(gatewayResponse);
    return NextResponse.json({ ...session, source: "api" });
  } catch {
    return NextResponse.json(null);
  }
}
