import { handleRuleError, normalizeHandle } from "@/shared/lib/ideaveHandle";
import { isHandleTaken } from "@/shared/lib/supabaseAdmin";

export const runtime = "nodejs";

/** 아이디 중복 확인: GET /api/auth/check-handle?handle=xxx → { available, message } */
export async function GET(request: Request) {
  const handle = normalizeHandle(new URL(request.url).searchParams.get("handle") ?? "");
  const ruleError = handleRuleError(handle);
  if (ruleError) {
    return Response.json({ available: false, message: ruleError });
  }
  try {
    const taken = await isHandleTaken(handle);
    return Response.json(
      taken
        ? { available: false, message: "이미 사용 중인 아이디예요" }
        : { available: true, message: "사용할 수 있는 아이디예요" },
    );
  } catch (error) {
    console.error("[auth/check-handle]", error);
    return Response.json({ available: false, message: "잠시 후 다시 확인해 주세요" }, { status: 500 });
  }
}
