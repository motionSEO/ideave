import { handleRuleError, normalizeHandle } from "@/shared/lib/ideaveHandle";
import { getSupabaseAdmin, isHandleTaken } from "@/shared/lib/supabaseAdmin";

export const runtime = "nodejs";

/**
 * 소셜 로그인으로 처음 들어온 사람이 IDEAVE 아이디를 정한다.
 * POST { handle, name } + Authorization: Bearer <access token>
 */
export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token) {
    return Response.json({ message: "로그인이 필요해요" }, { status: 401 });
  }
  let body: { handle?: unknown; name?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: "잘못된 요청이에요" }, { status: 400 });
  }
  const handle = normalizeHandle(typeof body.handle === "string" ? body.handle : "");
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 40) : "";
  const ruleError = handleRuleError(handle);
  if (ruleError) {
    return Response.json({ message: ruleError }, { status: 400 });
  }

  try {
    const admin = getSupabaseAdmin();
    const { data: userData, error: userError } = await admin.auth.getUser(token);
    if (userError || !userData.user) {
      return Response.json({ message: "로그인이 필요해요" }, { status: 401 });
    }
    const userId = userData.user.id;
    const { data: existing } = await admin.from("profiles").select("handle").eq("id", userId).maybeSingle();
    if (existing?.handle) {
      return Response.json({ message: "이미 아이디를 정했어요" }, { status: 409 });
    }
    if (await isHandleTaken(handle)) {
      return Response.json({ message: "이미 사용 중인 아이디예요" }, { status: 409 });
    }
    const { error } = await admin
      .from("profiles")
      .upsert({ id: userId, handle, name: name || null }, { onConflict: "id" });
    if (error) {
      const duplicate = error.code === "23505";
      return Response.json(
        { message: duplicate ? "이미 사용 중인 아이디예요" : "저장하지 못했어요. 잠시 후 다시 시도해 주세요" },
        { status: duplicate ? 409 : 500 },
      );
    }
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[auth/handle]", error);
    return Response.json({ message: "저장하지 못했어요. 잠시 후 다시 시도해 주세요" }, { status: 500 });
  }
}
