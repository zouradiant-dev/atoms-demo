import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import {
  convertToModelMessages,
  stepCountIs,
  streamText,
  tool,
  type UIMessage,
} from "ai";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/server/db";
import { messages as messagesTable, projects, versions } from "@/server/db/schema";
import { getVisitorId } from "@/server/auth/visitor";
import { STARTER_FILES, type ProjectFiles } from "@/lib/starter-files";
import { buildEngineerSystemPrompt } from "@/server/agents/prompts";

export const maxDuration = 300;

function normalizePath(path: string): string {
  const trimmed = path.trim();
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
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
  const db = getDb();

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.visitorId, visitorId)))
    .limit(1);

  if (!project) {
    return NextResponse.json({ error: "项目不存在或无权访问" }, { status: 404 });
  }

  // 加载当前版本文件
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

  const writtenFiles = new Map<string, string>();
  const deletedPaths = new Set<string>();
  let finishTitle: string | null = null;

  const provider = createOpenAICompatible({
    name: "atoms-llm",
    baseURL: process.env.LLM_BASE_URL,
    apiKey: process.env.LLM_API_KEY,
  });

  const modelMessages = await convertToModelMessages(incomingMessages);

  const result = streamText({
    model: provider.chatModel(process.env.LLM_MODEL),
    system: buildEngineerSystemPrompt(baseFiles),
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
    onFinish: async ({ messages: finalMessages }) => {
      try {
        const now = new Date();
        // 保存消息（按 id upsert，且通过 setWhere 严格限定仅允许更新当前项目的消息）
        for (const msg of finalMessages) {
          const metadata =
            (msg.metadata as Record<string, unknown> | undefined) ?? {
              agent: msg.role === "assistant" ? "alex" : undefined,
            };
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

        // 基于最新已落库版本做增量合并，避免并发生成时整份快照互相覆盖
        const hasFileChanges = writtenFiles.size > 0 || deletedPaths.size > 0;
        if (hasFileChanges) {
          const [latestProject] = await db
            .select({ currentVersionId: projects.currentVersionId })
            .from(projects)
            .where(and(eq(projects.id, projectId), eq(projects.visitorId, visitorId)))
            .limit(1);

          const targetVersionId = latestProject?.currentVersionId ?? currentVersionId;
          if (targetVersionId) {
            const [latestVersion] = await db
              .select()
              .from(versions)
              .where(and(eq(versions.id, targetVersionId), eq(versions.projectId, projectId)))
              .limit(1);

            const mergedFiles: ProjectFiles = {
              ...(latestVersion?.files ?? baseFiles),
            };
            for (const [filePath, content] of writtenFiles.entries()) {
              mergedFiles[filePath] = content;
            }
            for (const deletedPath of deletedPaths.values()) {
              delete mergedFiles[deletedPath];
            }

            await db
              .update(versions)
              .set({
                files: mergedFiles,
                title: finishTitle ?? latestVersion?.title ?? "已更新",
              })
              .where(and(eq(versions.id, targetVersionId), eq(versions.projectId, projectId)));
          }
        }

        await db
          .update(projects)
          .set({ updatedAt: now })
          .where(and(eq(projects.id, projectId), eq(projects.visitorId, visitorId)));
      } catch (err) {
        console.error("[/api/chat onFinish] persist failed:", err);
      }
    },
  });
}
