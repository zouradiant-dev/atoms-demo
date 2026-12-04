import { sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { usageLimits } from "@/server/db/schema";

interface RateLimitResult {
  allowed: boolean;
  reason?: string;
}

const VISITOR_PER_MINUTE = 5;
const VISITOR_PER_DAY = 50;
const IP_PER_DAY = 100;

async function incrementBucket(key: string): Promise<number> {
  const db = getDb();
  const rows = await db
    .insert(usageLimits)
    .values({ key, count: 1, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: usageLimits.key,
      set: {
        count: sql`${usageLimits.count} + 1`,
        updatedAt: new Date(),
      },
    })
    .returning({ count: usageLimits.count });

  return rows[0]?.count ?? 1;
}

export async function checkChatRateLimit(
  visitorId: string,
  ip: string
): Promise<RateLimitResult> {
  const now = new Date();
  const dayBucket = now.toISOString().slice(0, 10); // YYYY-MM-DD
  const minBucket = now.toISOString().slice(0, 16); // YYYY-MM-DDTHH:MM

  try {
    const [vMin, vDay, ipDay] = await Promise.all([
      incrementBucket(`v:min:${visitorId}:${minBucket}`),
      incrementBucket(`v:day:${visitorId}:${dayBucket}`),
      incrementBucket(`ip:day:${ip}:${dayBucket}`),
    ]);

    if (vMin > VISITOR_PER_MINUTE) {
      return {
        allowed: false,
        reason: "请求过于频繁（每分钟最多 5 次），请稍等片刻再试。",
      };
    }
    if (vDay > VISITOR_PER_DAY) {
      return {
        allowed: false,
        reason: "今日对话次数已达上限（50 次/天），请明天再试。",
      };
    }
    if (ipDay > IP_PER_DAY) {
      return {
        allowed: false,
        reason: "当前网络今日调用次数已达上限，请稍后再试。",
      };
    }
    return { allowed: true };
  } catch (err) {
    // 限流表异常时不阻断正常服务，仅记录日志
    console.error("[rate-limit] check failed:", err);
    return { allowed: true };
  }
}
