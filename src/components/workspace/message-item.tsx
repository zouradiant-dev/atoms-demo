"use client";

import { useState } from "react";
import type { UIMessage } from "ai";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  FileCode2,
  Layers,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Workflow,
} from "lucide-react";
import type { Version } from "@/server/db/schema";
import type {
  CodeReviewReport,
  ProductPlan,
  ReviewIssue,
} from "@/server/agents/prompts";
import { PlanCard } from "@/components/workspace/plan-card";
import { ReviewCard } from "@/components/workspace/review-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface ExtractedTool {
  toolName: string;
  toolCallId: string;
  state: string;
  input: Record<string, unknown> | undefined;
  output: Record<string, unknown> | undefined;
}

export function extractToolPart(part: unknown): ExtractedTool | null {
  if (!part || typeof part !== "object") return null;
  const p = part as Record<string, unknown>;
  const type = typeof p.type === "string" ? p.type : "";

  if (type.startsWith("tool-")) {
    return {
      toolName: type.slice(5),
      toolCallId: String(p.toolCallId ?? ""),
      state: String(p.state ?? ""),
      input: (p.input as Record<string, unknown> | undefined) ?? undefined,
      output: (p.output as Record<string, unknown> | undefined) ?? undefined,
    };
  }
  if (type === "dynamic-tool" && typeof p.toolName === "string") {
    return {
      toolName: p.toolName,
      toolCallId: String(p.toolCallId ?? ""),
      state: String(p.state ?? ""),
      input: (p.input as Record<string, unknown> | undefined) ?? undefined,
      output: (p.output as Record<string, unknown> | undefined) ?? undefined,
    };
  }
  return null;
}

interface MessageItemProps {
  message: UIMessage;
  isStreamingMessage: boolean;
  isLastAssistant: boolean;
  linkedVersion?: Version;
  isCurrentVersion?: boolean;
  isBusy?: boolean;
  onOpenFile: (path: string) => void;
  onSuggestionClick?: (text: string) => void;
  onRestoreVersion?: (version: Version) => void;
  onApprovePlan?: (excludedFeatures: string[]) => void;
  onRequestPlanRevision?: () => void;
  onFixReviewIssues?: (issues: ReviewIssue[]) => void;
}

type TimelineGroup =
  | { kind: "text"; text: string; key: string }
  | { kind: "files"; items: ExtractedTool[]; key: string };

export function MessageItem({
  message,
  isStreamingMessage,
  isLastAssistant,
  linkedVersion,
  isCurrentVersion,
  isBusy,
  onOpenFile,
  onSuggestionClick,
  onRestoreVersion,
  onApprovePlan,
  onRequestPlanRevision,
  onFixReviewIssues,
}: MessageItemProps) {
  const [workflowOpen, setWorkflowOpen] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  if (message.role === "user") {
    const text = message.parts
      .filter((p): p is { type: "text"; text: string } => p.type === "text")
      .map((p) => p.text)
      .join("\n");

    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-indigo-600/25 border border-indigo-500/30 px-3.5 py-2.5 text-sm text-foreground leading-relaxed whitespace-pre-wrap break-words">
          {text}
        </div>
      </div>
    );
  }

  // 解析助手消息的 parts：时间线步骤 + 结尾 finish 卡片 + 计划卡片 + 审查卡片
  const groups: TimelineGroup[] = [];
  let finishTool: ExtractedTool | null = null;
  let planTool: ExtractedTool | null = null;
  let reviewTool: ExtractedTool | null = null;
  let stepCount = 0;

  message.parts.forEach((part, idx) => {
    if (part.type === "text") {
      const trimmed = part.text.trim();
      if (!trimmed) return;
      groups.push({ kind: "text", text: trimmed, key: `text-${idx}` });
      return;
    }

    const tool = extractToolPart(part);
    if (!tool) return;

    if (tool.toolName === "finish") {
      finishTool = tool;
      return;
    }

    if (tool.toolName === "submit_plan") {
      planTool = tool;
      return;
    }

    if (tool.toolName === "submit_review") {
      reviewTool = tool;
      return;
    }

    if (tool.toolName === "write_file" || tool.toolName === "delete_file") {
      stepCount += 1;
      const prev = groups[groups.length - 1];
      if (prev && prev.kind === "files") {
        prev.items.push(tool);
      } else {
        groups.push({
          kind: "files",
          items: [tool],
          key: `files-${idx}`,
        });
      }
    }
  });

  const meta = (message.metadata as Record<string, unknown> | undefined) ?? {};
  const isBob = meta.agent === "bob" || Boolean(reviewTool);
  const isEmma = !isBob && (meta.agent === "emma" || Boolean(planTool));

  const finishData = finishTool
    ? ((finishTool as ExtractedTool).output ?? (finishTool as ExtractedTool).input)
    : undefined;
  const finishTitle = typeof finishData?.versionTitle === "string" ? finishData.versionTitle : "";
  const finishSummary = typeof finishData?.summary === "string" ? finishData.summary : "";
  const finishSuggestions = Array.isArray(finishData?.suggestions)
    ? (finishData.suggestions.filter((s): s is string => typeof s === "string") as string[])
    : [];

  const planData = planTool
    ? (((planTool as ExtractedTool).output ??
        (planTool as ExtractedTool).input) as Partial<ProductPlan> | undefined)
    : undefined;
  const isPlanStreaming = Boolean(
    planTool &&
      ((planTool as ExtractedTool).state === "input-streaming" ||
        (planTool as ExtractedTool).state === "input-available")
  );

  const reviewData = reviewTool
    ? (((reviewTool as ExtractedTool).output ??
        (reviewTool as ExtractedTool).input) as Partial<CodeReviewReport> | undefined)
    : undefined;
  const isReviewStreaming = Boolean(
    reviewTool &&
      ((reviewTool as ExtractedTool).state === "input-streaming" ||
        (reviewTool as ExtractedTool).state === "input-available")
  );

  const isExpanded = isStreamingMessage ? true : workflowOpen;

  return (
    <div className="space-y-3">
      {/* 助手头像头栏（Emma 紫色 / Bob 琥珀色 / Alex 靛蓝） */}
      <div className="flex items-center gap-2">
        {isBob ? (
          <>
            <div className="flex size-6 items-center justify-center rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300">
              <ShieldAlert className="size-3.5" />
            </div>
            <span className="text-xs font-medium text-foreground">Bob</span>
            <span className="text-[11px] text-amber-300/80">· 架构与 QA</span>
          </>
        ) : isEmma ? (
          <>
            <div className="flex size-6 items-center justify-center rounded-full bg-violet-500/20 border border-violet-500/40 text-violet-300">
              <ClipboardList className="size-3.5" />
            </div>
            <span className="text-xs font-medium text-foreground">Emma</span>
            <span className="text-[11px] text-violet-300/80">· 产品经理</span>
          </>
        ) : (
          <>
            <div className="flex size-6 items-center justify-center rounded-full bg-indigo-500/20 border border-indigo-500/40 text-indigo-300">
              <Sparkles className="size-3.5" />
            </div>
            <span className="text-xs font-medium text-foreground">Alex</span>
            <span className="text-[11px] text-muted-foreground">· 工程师</span>
          </>
        )}
      </div>

      {/* Emma / Bob 的引导说明 */}
      {(isEmma || isBob) && groups.length > 0 && (
        <div className="space-y-2 text-xs leading-relaxed text-neutral-300">
          {groups.map((g) =>
            g.kind === "text" ? (
              <div
                key={g.key}
                className="prose prose-invert prose-xs max-w-none [&_p]:my-1"
              >
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{g.text}</ReactMarkdown>
              </div>
            ) : null
          )}
        </div>
      )}

      {/* Emma 计划确认卡片 */}
      {planData && (
        <PlanCard
          plan={planData}
          isStreaming={isPlanStreaming}
          canApprove={isLastAssistant && !isBusy}
          onApprove={(excluded) => onApprovePlan?.(excluded)}
          onRequestRevision={() => onRequestPlanRevision?.()}
        />
      )}

      {/* Bob 代码审查报告卡片 */}
      {reviewData && (
        <ReviewCard
          report={reviewData}
          isStreaming={isReviewStreaming}
          canFix={isLastAssistant && !isBusy}
          onOpenFile={onOpenFile}
          onFixIssues={(issues) => onFixReviewIssues?.(issues)}
        />
      )}

      {/* Alex 可折叠工作流程时间线 */}
      {!isEmma && !isBob && groups.length > 0 && (
        <div className="rounded-xl border border-border/80 bg-card/40 overflow-hidden">
          <button
            type="button"
            onClick={() => setWorkflowOpen((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-2 text-xs text-muted-foreground hover:bg-muted/40 transition-colors"
          >
            <span className="flex items-center gap-1.5 font-medium">
              <Workflow className="size-3.5 text-indigo-400" />
              {isStreamingMessage
                ? "工作流程"
                : stepCount > 0
                ? `已处理 ${stepCount} 个文件操作`
                : "工作流程"}
            </span>
            {isExpanded ? (
              <ChevronUp className="size-3.5" />
            ) : (
              <ChevronDown className="size-3.5" />
            )}
          </button>

          {isExpanded && (
            <div className="border-t border-border/60 px-3 py-3 space-y-3">
              {groups.map((group) => {
                if (group.kind === "text") {
                  return (
                    <div key={group.key} className="relative pl-4">
                      <span className="absolute left-0 top-2 size-1.5 rounded-full bg-muted-foreground/50" />
                      <div className="prose prose-invert prose-xs max-w-none text-xs leading-relaxed text-neutral-300 [&_p]:my-1 [&_ul]:my-1 [&_li]:my-0.5 [&_code]:rounded [&_code]:bg-white/10 [&_code]:px-1 [&_code]:py-0.5">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {group.text}
                        </ReactMarkdown>
                      </div>
                    </div>
                  );
                }

                // 文件操作卡片组（超过 2 个时默认折叠）
                const isGroupExpanded = Boolean(expandedGroups[group.key]);
                const visibleItems =
                  !isGroupExpanded && group.items.length > 2
                    ? group.items.slice(0, 2)
                    : group.items;
                const hiddenCount = group.items.length - visibleItems.length;

                return (
                  <div key={group.key} className="pl-4 space-y-1.5">
                    {visibleItems.map((item, i) => {
                      const path =
                        typeof item.input?.path === "string"
                          ? item.input.path
                          : typeof item.output?.path === "string"
                          ? item.output.path
                          : "文件";
                      const isWriting =
                        item.state === "input-streaming" ||
                        item.state === "input-available";
                      const isError =
                        item.state === "output-error" ||
                        item.output?.ok === false;
                      const lines =
                        typeof item.output?.lines === "number"
                          ? item.output.lines
                          : typeof item.input?.content === "string"
                          ? item.input.content.split("\n").length
                          : null;

                      return (
                        <button
                          key={item.toolCallId || `${group.key}-${i}`}
                          type="button"
                          onClick={() => onOpenFile(path)}
                          className="flex w-full items-center gap-2 rounded-lg border border-border/80 bg-background/60 px-2.5 py-1.5 text-left text-xs hover:border-indigo-500/40 hover:bg-background transition-colors"
                        >
                          {isWriting ? (
                            <Loader2 className="size-3.5 shrink-0 animate-spin text-indigo-400" />
                          ) : isError ? (
                            <AlertCircle className="size-3.5 shrink-0 text-destructive" />
                          ) : item.toolName === "delete_file" ? (
                            <Trash2 className="size-3.5 shrink-0 text-amber-400" />
                          ) : (
                            <FileCode2 className="size-3.5 shrink-0 text-emerald-400" />
                          )}
                          <span className="text-muted-foreground shrink-0">
                            {item.toolName === "delete_file" ? "删除文件" : "写入文件"}
                          </span>
                          <code className="truncate font-mono text-foreground flex-1">
                            {path}
                          </code>
                          {isWriting ? (
                            <span className="text-[10px] text-indigo-300 shrink-0">
                              正在写入…
                            </span>
                          ) : lines ? (
                            <span className="text-[10px] text-muted-foreground shrink-0">
                              {lines} 行
                            </span>
                          ) : null}
                        </button>
                      );
                    })}

                    {hiddenCount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGroups((prev) => ({
                            ...prev,
                            [group.key]: true,
                          }))
                        }
                        className="text-[11px] text-indigo-300 hover:text-indigo-200 px-1 py-0.5"
                      >
                        显示 {hiddenCount} 个更多 ▾
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 完成总结 */}
      {finishSummary && (
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
            <CheckCircle2 className="size-3.5" />
            <span>{finishTitle || "构建完成"}</span>
          </div>
          <div className="prose prose-invert prose-xs max-w-none text-xs leading-relaxed text-neutral-200 [&_p]:my-1 [&_ul]:my-1">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{finishSummary}</ReactMarkdown>
          </div>
        </div>
      )}

      {/* P5 版本快照卡片 */}
      {linkedVersion && !isStreamingMessage && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card/60 px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="size-3.5 shrink-0 text-indigo-400" />
            <Badge
              variant="secondary"
              className="font-mono text-[10px] px-1.5 py-0 shrink-0"
            >
              版本 {linkedVersion.number}
            </Badge>
            <span className="text-xs text-foreground truncate">
              {linkedVersion.title}
            </span>
          </div>
          {!isCurrentVersion && onRestoreVersion && (
            <Button
              variant="ghost"
              size="xs"
              disabled={isBusy}
              onClick={() => onRestoreVersion(linkedVersion)}
              className="text-[11px] text-indigo-300 hover:text-indigo-200 shrink-0"
            >
              <RotateCcw className="size-3" />
              恢复到此版本
            </Button>
          )}
        </div>
      )}

      {/* 后续建议气泡 */}
      {isLastAssistant && !isStreamingMessage && finishSuggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {finishSuggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              disabled={isBusy}
              onClick={() => onSuggestionClick?.(suggestion)}
              className="rounded-full border border-border bg-card/70 px-3 py-1 text-[11px] text-muted-foreground hover:border-indigo-500/50 hover:text-foreground transition-colors"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
