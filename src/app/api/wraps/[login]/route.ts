import { readWrap } from "@/lib/build-wrap";
import { respond } from "../respond";

export async function GET(_request: Request, { params }: { params: Promise<{ login: string }> }) {
  const { login } = await params;
  // Nothing saved is also a 404. It does not mean GitHub has no such user.
  return respond((await readWrap(login)) ?? { status: "error", code: "not_found" });
}
