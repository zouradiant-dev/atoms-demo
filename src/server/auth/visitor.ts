import { cookies, headers } from "next/headers";
import { nanoid } from "nanoid";
import { VISITOR_COOKIE_NAME } from "@/lib/constants";

/**
 * 获取当前匿名访客 ID：
 * 优先读取 httpOnly cookie；首次请求时读取 middleware 注入的 x-visitor-id header。
 */
export async function getVisitorId(): Promise<string> {
  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(VISITOR_COOKIE_NAME)?.value;
  if (fromCookie) return fromCookie;

  const headerStore = await headers();
  const fromHeader = headerStore.get("x-visitor-id");
  if (fromHeader) return fromHeader;

  return nanoid();
}
