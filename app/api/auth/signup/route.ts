import {
  handleRuleError,
  handleToAuthEmail,
  normalizeHandle,
  passwordRuleError,
} from "@/shared/lib/ideaveHandle";
import { getSupabaseAdmin, isHandleTaken } from "@/shared/lib/supabaseAdmin";

export const runtime = "nodejs";

/**
 * IDEAVE 아이디 가입: POST { handle, password, name }.
 * 계정은 서버가 만들고(이메일 확인 완료 상태 → 메일 없음), 브라우저는 성공 후 같은 아이디·비밀번호로 로그인한다.
 */
export async function POST(request: Request) {
  let body: { handle?: unknown; password?: unknown; name?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: "잘못된 요청이에요" }, { status: 400 });
  }
  const handle = normalizeHandle(typeof body.handle === "string" ? body.handle : "");
  const password = typeof body.password === "string" ? body.password : "";
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 40) : "";

  const problem = handleRuleError(handle) ?? passwordRuleError(password) ?? (name ? null : "이름을 입력해 주세요");
  if (problem) {
    return Response.json({ message: problem }, { status: 400 });
  }

  try {
    if (await isHandleTaken(handle)) {
      return Response.json({ message: "이미 사용 중인 아이디예요" }, { status: 409 });
    }
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.auth.admin.createUser({
      email: handleToAuthEmail(handle),
      password,
      email_confirm: true,
      user_metadata: { handle, name },
    });
    if (error || !data.user) {
      // 같은 내부 주소가 이미 있으면(동시에 가입) 중복으로 본다.
      const duplicate = /already|registered|exists/i.test(error?.message ?? "");
      return Response.json(
        { message: duplicate ? "이미 사용 중인 아이디예요" : "가입하지 못했어요. 잠시 후 다시 시도해 주세요" },
        { status: duplicate ? 409 : 500 },
      );
    }
    const { error: profileError } = await admin.from("profiles").insert({ id: data.user.id, handle, name });
    if (profileError) {
      // 아이디 저장에 실패하면(동시 가입으로 겹침 등) 방금 만든 계정을 지워 반쪽 계정을 남기지 않는다.
      await admin.auth.admin.deleteUser(data.user.id);
      const duplicate = profileError.code === "23505";
      return Response.json(
        { message: duplicate ? "이미 사용 중인 아이디예요" : "가입하지 못했어요. 잠시 후 다시 시도해 주세요" },
        { status: duplicate ? 409 : 500 },
      );
    }
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[auth/signup]", error);
    return Response.json({ message: "가입하지 못했어요. 잠시 후 다시 시도해 주세요" }, { status: 500 });
  }
}
