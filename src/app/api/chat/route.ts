import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import {
  convertToModelMessages,
  hasToolCall,
  stepCountIs,
  streamText,
  tool,
  type UIMessage,
} from "ai";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/server/db";
import { messages as messagesTable, projects, versions } from "@/server/db/schema";
import { getVisitorId } from "@/server/auth/visitor";
import { checkChatRateLimit } from "@/server/rate-limit";
import { STARTER_FILES, type ProjectFiles } from "@/lib/starter-files";
import {
  PLANNER_SYSTEM_PROMPT,
  buildEngineerSystemPrompt,
  buildReviewerSystemPrompt,
  type ProductPlan,
} from "@/server/agents/prompts";

export const maxDuration = 300;

function normalizePath(path: string): string {
  const trimmed = path.trim();
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

function getLastUserText(messages: UIMessage[]): string {
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  if (!lastUser) return "";
  return lastUser.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join("\n")
    .trim();
}

function extractLatestPlan(messages: UIMessage[]): ProductPlan | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role !== "assistant") continue;
    for (const part of msg.parts) {
      if (!part || typeof part !== "object") continue;
      const p = part as Record<string, unknown>;
      const type = typeof p.type === "string" ? p.type : "";
      const isPlanTool =
        type === "tool-submit_plan" ||
        (type === "dynamic-tool" && p.toolName === "submit_plan");
      if (isPlanTool) {
        const data = (p.output ?? p.input) as ProductPlan | undefined;
        if (data && typeof data.appName === "string") {
          return data;
        }
      }
    }
  }
  return null;
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "数据库未配置" }, { status: 500 });
  }
  if (!process.env.LLM_API_KEY || !process.env.LLM_BASE_URL || !process.env.LLM_MODEL) {
    return NextResponse.json(
      { error: "LLM 环境变量（LLM_API_KEY / LLM_BASE_URL / LLM_MODEL）未配置" },
      { status: 500 }
    );
  }

  let body: { id?: string; messages?: UIMessage[]; mode?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "无效的请求体" }, { status: 400 });
  }

  const projectId = body.id;
  const incomingMessages = body.messages ?? [];
  if (!projectId || !Array.isArray(incomingMessages)) {
    return NextResponse.json({ error: "缺少 projectId 或 messages" }, { status: 400 });
  }

  const visitorId = await getVisitorId();

  // 安全校验：消息长度上限 + 限流防刷
  const lastUserText = getLastUserText(incomingMessages);
  if (lastUserText.length > 4000) {
    return NextResponse.json(
      { error: "单条消息长度不能超过 4000 字，请精简后再试。" },
      { status: 400 }
    );
  }

  const forwarded = request.headers.get("x-forwarded-for");
  const clientIp =
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  const rateLimit = await checkChatRateLimit(visitorId, clientIp);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: rateLimit.reason ?? "请求过于频繁，请稍后再试。" },
      { status: 429 }
    );
  }

  const db = getDb();

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.visitorId, visitorId)))
    .limit(1);

  if (!project) {
    return NextResponse.json({ error: "项目不存在或无权访问" }, { status: 404 });
  }

  // 判断当前走 Bob（代码审查）/ Emma（计划模式）/ Alex（构建模式）
  const isConfirmingPlan = lastUserText.startsWith("确认计划");
  const useReviewer = body.mode === "review";
  const usePlanner = body.mode === "plan" && !isConfirmingPlan;

  const provider = createOpenAICompatible({
    name: "atoms-llm",
    baseURL: process.env.LLM_BASE_URL,
    apiKey: process.env.LLM_API_KEY,
  });

  const modelMessages = await convertToModelMessages(incomingMessages);

  // ========== 分支 0：Bob 架构与 QA 审查员（代码审查模式）==========
  if (useReviewer) {
    let reviewFiles: ProjectFiles = { ...STARTER_FILES };
    if (project.currentVersionId) {
      const [ver] = await db
        .select()
        .from(versions)
        .where(
          and(
            eq(versions.id, project.currentVersionId),
            eq(versions.projectId, projectId)
          )
        )
        .limit(1);
      if (ver) {
        reviewFiles = { ...ver.files };
      }
    }

    const result = streamText({
      model: provider.chatModel(process.env.LLM_MODEL),
      system: buildReviewerSystemPrompt(reviewFiles),
      messages: modelMessages,
      maxOutputTokens: 4096,
      stopWhen: [hasToolCall("submit_review"), stepCountIs(4)],
      tools: {
        submit_review: tool({
          description: "提交结构化代码审查与 QA 质量报告",
          inputSchema: z.object({
            score: z.number().int().min(0).max(100).describe("整体质量评分 0-100"),
            verdict: z.string().describe("一句话总体评价，不超过 30 字"),
            strengths: z
              .array(z.string())
              .min(1)
              .max(4)
              .describe("项目亮点列表"),
            issues: z
              .array(
                z.object({
                  severity: z.enum(["P0", "P1", "P2"]),
                  title: z.string().describe("问题标题，不超过 16 字"),
                  file: z.string().describe("涉及的文件路径，如 /App.tsx"),
                  suggestion: z.string().describe("具体可执行的修改建议"),
                })
              )
              .max(6),
          }),
          execute: async (report) => report,
        }),
      },
    });

    return result.toUIMessageStreamResponse({
      originalMessages: incomingMessages,
      messageMetadata: () => ({ agent: "bob" }),
      onFinish: async ({ messages: finalMessages }) => {
        try {
          const now = new Date();
          for (const msg of finalMessages) {
            const existingMeta =
              (msg.metadata as Record<string, unknown> | undefined) ?? {};
            const metadata =
              msg.role === "assistant"
                ? { ...existingMeta, agent: existingMeta.agent ?? "bob" }
                : existingMeta;

            await db
              .insert(messagesTable)
              .values({
                id: msg.id,
                projectId,
                role: msg.role,
                parts: msg.parts as unknown[],
                metadata,
                createdAt: now,
              })
              .onConflictDoUpdate({
                target: messagesTable.id,
                set: {
                  parts: msg.parts as unknown[],
                  metadata,
                },
                setWhere: eq(messagesTable.projectId, projectId),
              });
          }

          await db
            .update(projects)
            .set({ updatedAt: now })
            .where(and(eq(projects.id, projectId), eq(projects.visitorId, visitorId)));
        } catch (err) {
          console.error("[/api/chat reviewer onFinish] persist failed:", err);
        }
      },
    });
  }

  // ========== 分支 A：Emma 产品经理（计划模式）==========
  if (usePlanner) {
    let plannedAppName: string | null = null;

    const result = streamText({
      model: provider.chatModel(process.env.LLM_MODEL),
      system: PLANNER_SYSTEM_PROMPT,
      messages: modelMessages,
      maxOutputTokens: 4096,
      stopWhen: [hasToolCall("submit_plan"), stepCountIs(4)],
      tools: {
        submit_plan: tool({
          description: "提交结构化产品计划供用户确认",
          inputSchema: z.object({
            appName: z.string().describe("简短有辨识度的中文应用名，不超过 12 字"),
            summary: z.string().describe("一句话概括应用定位和本地存储方式"),
            features: z
              .array(
                z.object({
                  name: z.string().describe("功能名称"),
                  description: z.string().describe("简短描述，不超过 25 字"),
                  priority: z.enum(["P0", "P1"]),
                })
              )
              .min(3)
              .max(8),
            pages: z.array(z.string()).min(1).max(6).describe("页面或主要视图区块"),
            designStyle: z.string().describe("一句话视觉风格描述"),
            files: z
              .array(
                z.object({
                  path: z.string().describe("以 / 开头的文件路径"),
                  purpose: z.string().describe("文件职责"),
                })
              )
              .min(1)
              .max(8),
          }),
          execute: async (plan) => {
            plannedAppName = plan.appName;
            return plan;
          },
        }),
      },
    });

    return result.toUIMessageStreamResponse({
      originalMessages: incomingMessages,
      messageMetadata: () => ({ agent: "emma" }),
      onFinish: async ({ messages: finalMessages }) => {
        try {
          const now = new Date();
          for (const msg of finalMessages) {
            const existingMeta =
              (msg.metadata as Record<string, unknown> | undefined) ?? {};
            const metadata =
              msg.role === "assistant"
                ? { ...existingMeta, agent: existingMeta.agent ?? "emma" }
                : existingMeta;

            await db
              .insert(messagesTable)
              .values({
                id: msg.id,
                projectId,
                role: msg.role,
                parts: msg.parts as unknown[],
                metadata,
                createdAt: now,
              })
              .onConflictDoUpdate({
                target: messagesTable.id,
                set: {
                  parts: msg.parts as unknown[],
                  metadata,
                },
                setWhere: eq(messagesTable.projectId, projectId),
              });
          }

          await db
            .update(projects)
            .set({
              updatedAt: now,
              ...(plannedAppName ? { title: plannedAppName.slice(0, 60) } : {}),
            })
            .where(and(eq(projects.id, projectId), eq(projects.visitorId, visitorId)));
        } catch (err) {
          console.error("[/api/chat planner onFinish] persist failed:", err);
        }
      },
    });
  }

  // ========== 分支 B：Alex 工程师（构建模式 / 确认计划后执行）==========
  let baseFiles: ProjectFiles = { ...STARTER_FILES };
  const currentVersionId = project.currentVersionId;
  if (currentVersionId) {
    const [ver] = await db
      .select()
      .from(versions)
      .where(and(eq(versions.id, currentVersionId), eq(versions.projectId, projectId)))
      .limit(1);
    if (ver) {
      baseFiles = { ...ver.files };
    }
  }

  const approvedPlan = extractLatestPlan(incomingMessages);
  const writtenFiles = new Map<string, string>();
  const deletedPaths = new Set<string>();
  let finishTitle: string | null = null;

  const result = streamText({
    model: provider.chatModel(process.env.LLM_MODEL),
    system: buildEngineerSystemPrompt(baseFiles, approvedPlan),
    messages: modelMessages,
    maxOutputTokens: 8192,
    stopWhen: stepCountIs(25),
    tools: {
      write_file: tool({
        description: "创建或完整覆盖项目中的一个代码文件",
        inputSchema: z.object({
          path: z.string().describe("以 / 开头的文件路径，如 /App.tsx"),
          content: z.string().describe("该文件的完整源代码内容"),
        }),
        execute: async ({ path, content }) => {
          const normalized = normalizePath(path);
          if (normalized === "/index.tsx") {
            return { ok: false, path: normalized, error: "不要修改入口文件 /index.tsx" };
          }
          writtenFiles.set(normalized, content);
          deletedPaths.delete(normalized);
          const lines = content.split("\n").length;
          return { ok: true, path: normalized, lines };
        },
      }),
      delete_file: tool({
        description: "删除项目中不再需要的文件",
        inputSchema: z.object({
          path: z.string().describe("要删除的文件路径"),
        }),
        execute: async ({ path }) => {
          const normalized = normalizePath(path);
          if (normalized === "/index.tsx" || normalized === "/App.tsx") {
            return { ok: false, path: normalized, error: "不能删除核心入口文件" };
          }
          writtenFiles.delete(normalized);
          deletedPaths.add(normalized);
          return { ok: true, path: normalized };
        },
      }),
      finish: tool({
        description: "所有文件编写完成后调用一次，总结成果并给出后续建议",
        inputSchema: z.object({
          versionTitle: z.string().describe("不超过 12 字，概括本次改动"),
          summary: z.string().describe("简明列出实现的功能要点"),
          suggestions: z
            .array(z.string())
            .max(3)
            .describe("最多 3 条用户可能想要的下一步改进建议，每条不超过 15 字"),
        }),
        execute: async (input) => {
          finishTitle = input.versionTitle;
          return input;
        },
      }),
    },
  });

  return result.toUIMessageStreamResponse({
    originalMessages: incomingMessages,
    messageMetadata: () => ({ agent: "alex" }),
    onFinish: async ({ messages: finalMessages }) => {
      try {
        const now = new Date();
        const lastAssistant = [...finalMessages]
          .reverse()
          .find((m) => m.role === "assistant");

        let createdVersionId: string | null = null;
        let createdVersionNumber: number | null = null;
        let createdVersionTitle: string | null = null;

        // P5：若有文件变更，基于最新快照做增量合并并插入一条新的版本记录
        const hasFileChanges = writtenFiles.size > 0 || deletedPaths.size > 0;
        if (hasFileChanges) {
          const existingVersions = await db
            .select()
            .from(versions)
            .where(eq(versions.projectId, projectId))
            .orderBy(desc(versions.number));

          const latestVersion =
            existingVersions.find((v) => v.id === project.currentVersionId) ??
            existingVersions[0];
          const maxNumber = existingVersions[0]?.number ?? 0;
          const nextNumber = maxNumber + 1;

          const mergedFiles: ProjectFiles = {
            ...(latestVersion?.files ?? baseFiles),
          };
          for (const [filePath, content] of writtenFiles.entries()) {
            mergedFiles[filePath] = content;
          }
          for (const deletedPath of deletedPaths.values()) {
            delete mergedFiles[deletedPath];
          }

          createdVersionId = nanoid(12);
          createdVersionNumber = nextNumber;
          createdVersionTitle =
            finishTitle?.trim().slice(0, 30) || `版本 ${nextNumber}`;

          await db.insert(versions).values({
            id: createdVersionId,
            projectId,
            number: nextNumber,
            title: createdVersionTitle,
            files: mergedFiles,
            messageId: lastAssistant?.id ?? null,
            createdAt: now,
          });

          // 首轮构建时用 finishTitle 自动命名项目
          const shouldAutoRename =
            nextNumber === 1 && Boolean(finishTitle?.trim());

          await db
            .update(projects)
            .set({
              currentVersionId: createdVersionId,
              updatedAt: now,
              ...(shouldAutoRename
                ? { title: finishTitle!.trim().slice(0, 60) }
                : {}),
            })
            .where(and(eq(projects.id, projectId), eq(projects.visitorId, visitorId)));
        } else {
          await db
            .update(projects)
            .set({ updatedAt: now })
            .where(and(eq(projects.id, projectId), eq(projects.visitorId, visitorId)));
        }

        // 保存消息（通过 setWhere 严格限定仅更新当前项目归属的消息）
        for (const msg of finalMessages) {
          const existingMeta =
            (msg.metadata as Record<string, unknown> | undefined) ?? {};
          const isCurrentAssistant =
            lastAssistant && msg.id === lastAssistant.id;
          const metadata =
            msg.role === "assistant"
              ? {
                  ...existingMeta,
                  agent: existingMeta.agent ?? "alex",
                  ...(isCurrentAssistant && createdVersionId
                    ? {
                        versionId: createdVersionId,
                        versionNumber: createdVersionNumber,
                        versionTitle: createdVersionTitle,
                      }
                    : {}),
                }
              : existingMeta;

          await db
            .insert(messagesTable)
            .values({
              id: msg.id,
              projectId,
              role: msg.role,
              parts: msg.parts as unknown[],
              metadata,
              createdAt: now,
            })
            .onConflictDoUpdate({
              target: messagesTable.id,
              set: {
                parts: msg.parts as unknown[],
                metadata,
              },
              setWhere: eq(messagesTable.projectId, projectId),
            });
        }
      } catch (err) {
        console.error("[/api/chat engineer onFinish] persist failed:", err);
      }
    },
  });
}
