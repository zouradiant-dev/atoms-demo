"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ClipboardList,
  Code2,
  Eye,
  History,
  MessageSquare,
  Radio,
  RotateCcw,
  Share2,
  ShieldAlert,
  Sparkles,
  Square,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Project, ProjectMode, Version } from "@/server/db/schema";
import type { ReviewIssue } from "@/server/agents/prompts";
import type { ProjectFiles } from "@/lib/starter-files";
import { renameProject } from "@/server/actions/projects";
import { listVersions, restoreVersion } from "@/server/actions/versions";
import { publishProject } from "@/server/actions/publish";
import { useWorkspaceStore } from "@/store/workspace-store";
import { GlassTabs } from "@/components/liquid-glass/glass-tabs";
import { GlassActionButton } from "@/components/liquid-glass/glass-action-button";
import { SandpackPanel } from "@/components/workspace/sandpack-panel";
import {
  MessageItem,
  extractToolPart,
} from "@/components/workspace/message-item";
import { VersionHistorySheet } from "@/components/workspace/version-history-sheet";
import { PublishDialog } from "@/components/workspace/publish-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type ChatMode = ProjectMode | "review";

interface WorkspaceClientProps {
  project: Project;
  initialMessages: UIMessage[];
  initialVersions: Version[];
  initialFiles: ProjectFiles;
  initialPrompt?: string;
}

export function WorkspaceClient({
  project,
  initialMessages,
  initialVersions,
  initialFiles,
  initialPrompt,
}: WorkspaceClientProps) {
  const [title, setTitle] = useState(project.title);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [mode, setMode] = useState<ChatMode>(project.mode);
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // P5 版本状态
  const [versionsList, setVersionsList] = useState<Version[]>(initialVersions);
  const [currentVersionId, setCurrentVersionId] = useState<string | null>(
    project.currentVersionId ?? initialVersions[0]?.id ?? null
  );
  const [historyOpen, setHistoryOpen] = useState(false);
  const [previewingVersion, setPreviewingVersion] = useState<Version | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  // P7/P8：发布状态、消息排队、移动端视图切换
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishedSlug, setPublishedSlug] = useState<string | null>(
    project.publishedSlug ?? null
  );
  const [publishedVersionId, setPublishedVersionId] = useState<string | null>(
    project.publishedVersionId ?? null
  );
  const [queuedMessages, setQueuedMessages] = useState<string[]>([]);
  const [mobilePane, setMobilePane] = useState<"chat" | "workspace">("chat");
  const [autoFixEnabled, setAutoFixEnabled] = useState(false);
  const [autoFixSignal, setAutoFixSignal] = useState(0);
  const lastTurnWasAutoFixRef = useRef(false);

  const {
    activeTab,
    followAgent,
    initWorkspace,
    setFiles,
    upsertStreamingFile,
    commitFile,
    removeFile,
    clearStreaming,
    resetModifiedPaths,
    setActiveFile,
    setActiveTab,
    setFollowAgent,
    toggleFollowAgent,
    setIsGenerating,
    refreshPreview,
  } = useWorkspaceStore();

  useEffect(() => {
    initWorkspace(initialFiles);
  }, [project.id, initWorkspace, initialFiles]);

  const modeRef = useRef<ChatMode>(mode);
  modeRef.current = mode;

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        body: () => ({ mode: modeRef.current }),
      }),
    []
  );

  const { messages, sendMessage, stop, status, error } = useChat({
    id: project.id,
    messages: initialMessages,
    transport,
  });

  const isBusy = status === "submitted" || status === "streaming";

  useEffect(() => {
    setIsGenerating(isBusy);
  }, [isBusy, setIsGenerating]);

  useEffect(() => {
    if (error) {
      toast.error(error.message || "生成过程中出现错误，请稍后重试");
    }
  }, [error]);

  // 自动发送从首页带过来的初始需求（支持 sessionStorage 长上下文含附件文档 + URL ?q= 兼容 StrictMode）
  const autoSentRef = useRef(false);
  useEffect(() => {
    if (autoSentRef.current || initialMessages.length > 0) {
      return;
    }

    const pendingKey = `atoms_pending_prompt_${project.id}`;
    const pendingFromStorage =
      typeof window !== "undefined" ? sessionStorage.getItem(pendingKey) : null;
    const effectivePrompt = pendingFromStorage || initialPrompt;
    if (!effectivePrompt) return;

    const storageKey = `atoms_autosent_${project.id}`;
    if (typeof window !== "undefined" && sessionStorage.getItem(storageKey)) {
      sessionStorage.removeItem(pendingKey);
      window.history.replaceState(null, "", `/project/${project.id}`);
      return;
    }

    const timer = window.setTimeout(() => {
      if (autoSentRef.current) return;
      autoSentRef.current = true;
      sessionStorage.setItem(storageKey, "1");
      sessionStorage.removeItem(pendingKey);
      window.history.replaceState(null, "", `/project/${project.id}`);
      resetModifiedPaths();
      sendMessage({ text: effectivePrompt });
    }, 50);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    initialPrompt,
    initialMessages.length,
    project.id,
    sendMessage,
    resetModifiedPaths,
  ]);

  // 刷新版本列表与可能被自动更新的项目标题
  const syncVersionsFromServer = useCallback(async () => {
    try {
      const data = await listVersions(project.id);
      if (data.versions.length > 0) {
        setVersionsList(data.versions);
        setCurrentVersionId(data.currentVersionId);
      }
      if (data.projectTitle) {
        setTitle(data.projectTitle);
      }
    } catch {
      // 静默忽略，不影响主交互
    }
  }, [project.id]);

  // 跟随智能体：解析最新助手消息中的流式工具调用
  const committedCallsRef = useRef<Set<string>>(new Set());
  const prevStatusRef = useRef(status);

  useEffect(() => {
    const lastAssistant = [...messages]
      .reverse()
      .find((m) => m.role === "assistant");
    if (!lastAssistant) return;

    for (const part of lastAssistant.parts) {
      const tool = extractToolPart(part);
      if (!tool) continue;

      if (tool.toolName === "write_file") {
        const path =
          typeof tool.input?.path === "string" ? tool.input.path : "";
        const content =
          typeof tool.input?.content === "string" ? tool.input.content : "";

        if (
          (tool.state === "input-streaming" ||
            tool.state === "input-available") &&
          path &&
          content.length > 0
        ) {
          setPreviewingVersion(null);
          upsertStreamingFile(path, content);
          if (useWorkspaceStore.getState().followAgent) {
            setActiveTab("code");
            setActiveFile(path);
          }
        } else if (
          tool.state === "output-available" &&
          path &&
          !committedCallsRef.current.has(tool.toolCallId)
        ) {
          committedCallsRef.current.add(tool.toolCallId);
          commitFile(path, content);
        }
      } else if (
        tool.toolName === "delete_file" &&
        tool.state === "output-available" &&
        !committedCallsRef.current.has(tool.toolCallId)
      ) {
        const path =
          typeof tool.input?.path === "string" ? tool.input.path : "";
        if (path) {
          committedCallsRef.current.add(tool.toolCallId);
          removeFile(path);
        }
      }
    }
  }, [
    messages,
    upsertStreamingFile,
    commitFile,
    removeFile,
    setActiveFile,
    setActiveTab,
  ]);

  // 生成结束时切回预览、刷新、同步版本列表，并消费排队消息
  useEffect(() => {
    const wasBusy =
      prevStatusRef.current === "submitted" ||
      prevStatusRef.current === "streaming";
    prevStatusRef.current = status;

    if (wasBusy && status === "ready") {
      clearStreaming();
      if (useWorkspaceStore.getState().followAgent) {
        setActiveTab("preview");
      }
      refreshPreview();
      document.title = `✅ 已完成 · ${title}`;
      // 如果上一轮不是自动修复本身，则递增信号允许本轮触发最多 1 次自动修复
      if (!lastTurnWasAutoFixRef.current) {
        setAutoFixSignal((s) => s + 1);
      } else {
        lastTurnWasAutoFixRef.current = false;
      }
      window.setTimeout(() => {
        void syncVersionsFromServer();
      }, 600);
    }
  }, [status, title, clearStreaming, setActiveTab, refreshPreview, syncVersionsFromServer]);

  // 自动消费排队中的下一条消息
  useEffect(() => {
    if (status === "ready" && queuedMessages.length > 0) {
      const [nextText, ...rest] = queuedMessages;
      setQueuedMessages(rest);
      setPreviewingVersion(null);
      resetModifiedPaths();
      sendMessage({ text: nextText });
    }
  }, [status, queuedMessages, resetModifiedPaths, sendMessage]);

  // 自动滚动聊天容器内部到底部
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop =
        messagesContainerRef.current.scrollHeight;
    }
  }, [messages.length, status]);

  const handleSend = (overrideText?: string, overrideMode?: ChatMode) => {
    const text = (overrideText ?? input).trim();
    if (!text) return;
    if (isBusy) {
      if (!overrideText) setInput("");
      setQueuedMessages((prev) => [...prev, text]);
      toast.info("已加入待发送队列，当前轮次完成后自动执行");
      return;
    }
    if (overrideMode) {
      setMode(overrideMode);
      modeRef.current = overrideMode;
    }
    if (!overrideText) setInput("");
    setPreviewingVersion(null);
    resetModifiedPaths();
    sendMessage({ text });
  };

  const handleTriggerBobReview = () => {
    if (isBusy) {
      toast.info("请等待当前生成完成后再启动 Bob 代码审查");
      return;
    }
    handleSend(
      "请 Bob 全面审查当前项目的所有源码，排查运行时隐患、交互边界问题和可改进点，并输出结构化审查报告。",
      "review"
    );
  };

  const handleFixReviewIssues = (issues: ReviewIssue[]) => {
    const listText = issues
      .map(
        (item, idx) =>
          `${idx + 1}. [${item.severity}] ${item.title}（${item.file}）：${item.suggestion}`
      )
      .join("\n");
    handleSend(
      `请 Alex 根据 Bob 的代码审查意见修复以下问题，并保持其他功能正常：\n${listText}`,
      "build"
    );
  };

  const handleApprovePlan = (excludedFeatures: string[]) => {
    const excludedNote =
      excludedFeatures.length > 0
        ? `\n（以下功能本次不需要实现：${excludedFeatures.join("、")}）`
        : "";
    handleSend(`确认计划，请 Alex 按照计划开始构建应用。${excludedNote}`, "build");
  };

  const handleRequestPlanRevision = () => {
    setMode("plan");
    modeRef.current = "plan";
    inputRef.current?.focus();
    toast.info("请在下方输入框补充修改意见，Emma 会重新调整计划");
  };

  const handlePreviewVersion = (ver: Version) => {
    setPreviewingVersion(ver);
    setFiles(ver.files);
    setActiveTab("preview");
    setHistoryOpen(false);
    toast.info(`正在预览版本 v${ver.number}`);
  };

  const handleExitPreview = () => {
    const current =
      versionsList.find((v) => v.id === currentVersionId) ?? versionsList[0];
    setPreviewingVersion(null);
    if (current) {
      setFiles(current.files);
    }
  };

  const handleRestoreVersion = async (ver: Version) => {
    if (restoringId || isBusy) return;
    setRestoringId(ver.id);
    const res = await restoreVersion(project.id, ver.id);
    setRestoringId(null);

    if ("error" in res) {
      toast.error(res.error);
      return;
    }

    setVersionsList(res.versions);
    setCurrentVersionId(res.currentVersionId);
    setPreviewingVersion(null);
    setFiles(res.version.files);
    setActiveTab("preview");
    setHistoryOpen(false);
    toast.success(`已恢复到 v${ver.number}（生成新版本 v${res.version.number}）`);
  };

  const handleSaveTitle = async () => {
    setIsEditingTitle(false);
    const trimmed = title.trim();
    if (!trimmed || trimmed === project.title) {
      setTitle(project.title);
      return;
    }
    const res = await renameProject(project.id, trimmed);
    if ("error" in res) {
      toast.error(res.error);
      setTitle(project.title);
    } else {
      toast.success("已重命名项目");
    }
  };

  const handleOpenFile = (path: string) => {
    setFollowAgent(false);
    setActiveFile(path);
    setActiveTab("code");
  };

  const lastAssistantId = useMemo(() => {
    const found = [...messages].reverse().find((m) => m.role === "assistant");
    return found?.id;
  }, [messages]);

  const versionByMessageId = useMemo(() => {
    const map = new Map<string, Version>();
    for (const v of versionsList) {
      if (v.messageId) map.set(v.messageId, v);
    }
    return map;
  }, [versionsList]);

  const activeAgentLabel = useMemo(() => {
    if (mode === "review") return "Bob 正在审查代码与排查隐患…";
    if (mode === "plan") return "Emma 正在规划方案…";
    const lastAssistant = [...messages]
      .reverse()
      .find((m) => m.role === "assistant");
    const meta = (lastAssistant?.metadata as Record<string, unknown> | undefined) ?? {};
    if (meta.agent === "bob") return "Bob 正在审查代码…";
    if (meta.agent === "emma") return "Emma 正在规划方案…";
    return "Alex 正在工作…";
  }, [messages, mode]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      {/* 顶部栏（叠加极光顶光条让液态玻璃控件产生真实折射） */}
      <header className="relative isolate flex h-14 shrink-0 items-center justify-between border-b border-border bg-sidebar/80 px-3 gap-2">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-indigo-500/10 via-violet-500/10 to-sky-500/10"
        />
        {/* 左侧：返回 + 项目名 + 历史按钮 */}
        <div className="flex items-center gap-1.5 min-w-0">
          <Link
            href="/"
            className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            title="返回首页"
          >
            <ArrowLeft className="size-4" />
          </Link>

          {isEditingTitle ? (
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={handleSaveTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveTitle();
                if (e.key === "Escape") {
                  setTitle(project.title);
                  setIsEditingTitle(false);
                }
              }}
              className="h-7 w-48 rounded-md border border-indigo-500/50 bg-background px-2 text-xs font-medium outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => setIsEditingTitle(true)}
              className="truncate max-w-[200px] rounded-md px-2 py-1 text-xs font-medium hover:bg-muted transition-colors"
              title="点击重命名"
            >
              {title}
            </button>
          )}

          <Button
            variant="ghost"
            size="xs"
            onClick={() => setHistoryOpen(true)}
            title="版本历史"
            className="gap-1 text-muted-foreground hover:text-foreground"
          >
            <History className="size-3.5" />
            <span className="text-[11px] font-mono">
              v{versionsList.find((v) => v.id === currentVersionId)?.number ?? 0}
            </span>
          </Button>
        </div>

        {/* 中部：预览 / 代码 液态玻璃分段切换 */}
        <GlassTabs
          aria-label="工作区视图切换"
          size="sm"
          value={activeTab}
          onValueChange={setActiveTab}
          options={[
            { value: "preview", label: "预览", icon: <Eye className="size-3.5" /> },
            { value: "code", label: "代码", icon: <Code2 className="size-3.5" /> },
          ]}
        />

        {/* 右侧：跟随智能体 + Bob 审查 + 分享 + 液态玻璃发布按钮 */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleFollowAgent}
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              followAgent
                ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-200"
                : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
            }`}
            title="开启后，智能体写代码时自动切到代码视图，完成后自动切回预览"
          >
            <Radio
              className={`size-3 ${
                followAgent && isBusy ? "animate-pulse text-indigo-400" : ""
              }`}
            />
            {followAgent ? "正在跟随智能体" : "已暂停跟随"}
          </button>

          <Button
            variant="ghost"
            size="xs"
            disabled={isBusy}
            onClick={handleTriggerBobReview}
            className="text-xs text-amber-300 hover:text-amber-200 hover:bg-amber-500/10"
            title="让 Bob（架构师与 QA）全面审查当前项目源码并生成可勾选的修复清单"
          >
            <ShieldAlert className="size-3.5" />
            <span className="hidden sm:inline">Bob 审查</span>
          </Button>

          <Button
            variant="ghost"
            size="xs"
            onClick={() => setPublishOpen(true)}
            className="text-xs text-muted-foreground"
          >
            <Share2 className="size-3.5" />
            <span className="hidden md:inline">分享</span>
          </Button>
          <GlassActionButton
            size="sm"
            material="tinted"
            className="bg-indigo-600 text-white"
            pendingLabel="发布中"
            successLabel="已发布"
            errorLabel="发布失败"
            resetAfter={1800}
            onAction={async () => {
              const res = await publishProject(project.id);
              if ("error" in res) {
                toast.error(res.error);
                throw new Error(res.error);
              }
              setPublishedSlug(res.slug);
              setPublishedVersionId(res.publishedVersionId);
              toast.success(
                publishedSlug ? "已将最新版本更新至公开链接" : "应用已发布上线"
              );
              setPublishOpen(true);
            }}
          >
            {publishedSlug ? "更新发布" : "发布"}
          </GlassActionButton>
        </div>
      </header>

      {/* 移动端视图切换条（窄屏显示） */}
      <div className="flex md:hidden shrink-0 border-b border-border bg-sidebar/60 p-1.5 gap-1">
        <button
          type="button"
          onClick={() => setMobilePane("chat")}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
            mobilePane === "chat"
              ? "bg-muted text-foreground"
              : "text-muted-foreground"
          }`}
        >
          <MessageSquare className="size-3.5" />
          对话
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("workspace")}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
            mobilePane === "workspace"
              ? "bg-muted text-foreground"
              : "text-muted-foreground"
          }`}
        >
          <Eye className="size-3.5" />
          预览 / 代码
        </button>
      </div>

      {/* 主体左右分栏 */}
      <div className="flex flex-1 min-h-0">
        {/* 左侧对话区 */}
        <section
          className={`${
            mobilePane === "chat" ? "flex" : "hidden"
          } md:flex w-full md:w-[420px] shrink-0 min-h-0 flex-col border-r border-border bg-background overflow-hidden`}
        >
          <div
            ref={messagesContainerRef}
            className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5"
          >
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center px-6 space-y-2.5">
                <div className="flex size-10 items-center justify-center rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
                  <Sparkles className="size-5" />
                </div>
                <p className="text-sm font-medium">开始与 AI 团队对话</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  构建模式下 Alex 会直接编写代码；切换到计划模式可先由 Emma 规划方案，你确认后再构建。
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const linkedVersion = versionByMessageId.get(msg.id);
                return (
                  <MessageItem
                    key={msg.id}
                    message={msg}
                    isStreamingMessage={isBusy && msg.id === lastAssistantId}
                    isLastAssistant={msg.id === lastAssistantId}
                    linkedVersion={linkedVersion}
                    isCurrentVersion={
                      Boolean(linkedVersion) &&
                      linkedVersion?.id === currentVersionId
                    }
                    isBusy={isBusy}
                    onOpenFile={handleOpenFile}
                    onSuggestionClick={(text) => handleSend(text, "build")}
                    onRestoreVersion={handleRestoreVersion}
                    onApprovePlan={handleApprovePlan}
                    onRequestPlanRevision={handleRequestPlanRevision}
                    onFixReviewIssues={handleFixReviewIssues}
                  />
                );
              })
            )}

            {isBusy && (
              <div className="flex items-center gap-2 text-xs text-indigo-300 px-1">
                <span className="size-2 rounded-full bg-indigo-400 animate-pulse" />
                <span>{activeAgentLabel}</span>
              </div>
            )}
          </div>

          {/* 底部输入框 */}
          <div className="shrink-0 border-t border-border p-3 bg-sidebar/40 space-y-2">
            {queuedMessages.length > 0 && (
              <div className="flex items-center justify-between rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-[11px] text-indigo-200">
                <span className="truncate">
                  已排队 {queuedMessages.length} 条（下一条：{queuedMessages[0]}）
                </span>
                <button
                  type="button"
                  onClick={() => setQueuedMessages([])}
                  className="ml-2 shrink-0 text-indigo-300 hover:text-white"
                  title="清空队列"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}

            <div className="rounded-xl border border-border bg-card/90 focus-within:border-indigo-500/50 transition-colors">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={
                  isBusy
                    ? "按 Enter 将下一条指令加入队列…"
                    : mode === "review"
                    ? "输入重点关注的审查方向，Bob 会分析当前源码并出具质量报告…"
                    : mode === "plan"
                    ? "描述你的需求或对计划的调整，Emma 会先输出结构化方案…"
                    : "继续描述修改意见，例如：把主题改成深色模式…"
                }
                rows={3}
                className="w-full resize-none bg-transparent px-3.5 pt-3 pb-1 text-xs text-foreground placeholder:text-muted-foreground/70 focus:outline-none"
              />
              <div className="flex items-center justify-between px-2.5 pb-2 pt-1">
                <DropdownMenu>
                  <DropdownMenuTrigger className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background/70 px-2 text-[11px] font-medium text-foreground hover:bg-muted transition-colors outline-none">
                    {mode === "build" ? (
                      <>
                        <Wand2 className="size-3 text-indigo-400" />
                        构建
                      </>
                    ) : mode === "plan" ? (
                      <>
                        <ClipboardList className="size-3 text-violet-400" />
                        计划
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="size-3 text-amber-400" />
                        审查
                      </>
                    )}
                    <ChevronDown className="size-3 text-muted-foreground" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-60">
                    <DropdownMenuItem
                      onClick={() => setMode("build")}
                      className="flex flex-col items-start gap-0.5 py-2"
                    >
                      <span className="text-xs font-medium">构建模式（Alex）</span>
                      <span className="text-[11px] text-muted-foreground">
                        Alex 直接修改代码并刷新预览
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setMode("plan")}
                      className="flex flex-col items-start gap-0.5 py-2"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-medium">
                        计划模式（Emma）
                        <Badge className="h-4 px-1 text-[10px] bg-violet-500/20 text-violet-300 border-0">
                          规划
                        </Badge>
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        Emma 先规划，你确认后 Alex 再构建
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setMode("review")}
                      className="flex flex-col items-start gap-0.5 py-2"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-medium">
                        审查模式（Bob）
                        <Badge className="h-4 px-1 text-[10px] bg-amber-500/20 text-amber-300 border-0">
                          QA
                        </Badge>
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        Bob 审查代码与风险，勾选问题一键修复
                      </span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {isBusy ? (
                  <Button
                    size="icon-sm"
                    variant="destructive"
                    onClick={() => stop()}
                    title="停止生成"
                  >
                    <Square className="size-3 fill-current" />
                  </Button>
                ) : (
                  <Button
                    size="icon-sm"
                    onClick={() => handleSend()}
                    disabled={!input.trim()}
                    className="bg-foreground text-background hover:bg-foreground/90"
                    title="发送"
                  >
                    <ArrowUp className="size-3.5" />
                  </Button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 右侧 Sandpack 预览 + 代码区 */}
        <section
          className={`${
            mobilePane === "workspace" ? "flex" : "hidden"
          } md:flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden`}
        >
          {/* 历史版本预览横幅 */}
          {previewingVersion && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/15 px-3.5 py-2 text-xs text-amber-200">
              <div className="flex items-center gap-2 min-w-0">
                <History className="size-3.5 shrink-0 text-amber-400" />
                <span className="truncate">
                  正在预览历史版本 <strong>v{previewingVersion.number}</strong>（
                  {previewingVersion.title}）
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={handleExitPreview}
                  className="text-amber-100 hover:bg-amber-500/20 text-xs"
                >
                  返回当前
                </Button>
                <Button
                  size="xs"
                  disabled={Boolean(restoringId)}
                  onClick={() => handleRestoreVersion(previewingVersion)}
                  className="bg-amber-500 text-neutral-950 hover:bg-amber-400 text-xs"
                >
                  <RotateCcw className="size-3" />
                  恢复此版本
                </Button>
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0">
            <SandpackPanel
              projectTitle={title}
              publishedSlug={publishedSlug}
              onOpenPublish={() => setPublishOpen(true)}
              autoFixEnabled={autoFixEnabled}
              onToggleAutoFix={() => {
                setAutoFixEnabled((v) => {
                  const next = !v;
                  toast.info(
                    next
                      ? "已开启自动修复：生成出错时将自动交由 Alex 修复（每轮最多 1 次）"
                      : "已关闭自动修复"
                  );
                  return next;
                });
              }}
              autoFixSignal={autoFixSignal}
              onApplyTheme={(preset) => {
                toast.info(`已通知 Alex 切换为「${preset.name}」主题`);
                handleSend(preset.prompt, "build");
              }}
              onFixError={(errText, isAuto) => {
                if (isAuto) {
                  lastTurnWasAutoFixRef.current = true;
                }
                handleSend(
                  `${
                    isAuto ? "【自动修复】" : ""
                  }预览运行出错，请检查导出/导入和代码逻辑并修复以下报错：\n\`\`\`\n${errText.slice(
                    0,
                    1200
                  )}\n\`\`\``,
                  "build"
                );
              }}
            />
          </div>
        </section>
      </div>

      {/* P5 版本历史右侧抽屉 */}
      <VersionHistorySheet
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        versions={versionsList}
        currentVersionId={currentVersionId}
        previewingVersionId={previewingVersion?.id ?? null}
        restoringId={restoringId}
        onPreview={handlePreviewVersion}
        onRestore={handleRestoreVersion}
      />

      {/* P8 发布与分享弹窗 */}
      <PublishDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        projectId={project.id}
        publishedSlug={publishedSlug}
        publishedVersionId={publishedVersionId}
        currentVersionId={currentVersionId}
        currentVersionNumber={
          versionsList.find((v) => v.id === currentVersionId)?.number ?? 0
        }
        onUpdated={(slug, verId) => {
          setPublishedSlug(slug);
          setPublishedVersionId(verId);
        }}
      />
    </div>
  );
}
