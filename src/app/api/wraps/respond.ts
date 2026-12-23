import type { WrapErrorCode, WrapResponse } from "@/lib/types";

const ERROR_STATUS: Record<WrapErrorCode, number> = {
  bad_login: 400,
  not_found: 404,
  opted_out: 410,
  // The name is fine and the person exists, but there is nothing to build from.
  no_activity: 422,
  github_busy: 503,
  failed: 500,
};

export function respond(body: WrapResponse, status?: number): Response {
  const code = status ?? (body.status === "ready" ? 200 : body.status === "building" ? 202 : ERROR_STATUS[body.code]);
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (code === 202) headers["Retry-After"] = "2";
  if (code === 503) headers["Retry-After"] = "60";
  return Response.json(body, { status: code, headers });
}
