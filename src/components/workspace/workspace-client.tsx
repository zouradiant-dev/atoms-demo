"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  Radio,
  Share2,
  Sparkles,
  Square,
  UploadCloud,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import type { Project, ProjectMode } from "@/server/db/schema";
import type { ProjectFiles } from "@/lib/starter-files";
import { renameProject } from "@/server/actions/projects";
import { useWorkspaceStore } from "@/store/workspace-store";
import { SandpackPanel } from "@/components/workspace/sandpack-panel";
import {
  MessageItem,
  extractToolPart,
} from "@/components/workspace/message-item";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface WorkspaceClientProps {
  project: Project;
  initialMessages: UIMessage[];
  initialFiles: ProjectFiles;
  initialPrompt?: string;
}

export function WorkspaceClient({
  project,
  initialMessages,
  initialFiles,
  initialPrompt,
}: WorkspaceClientProps) {
  const [title, setTitle] = useState(project.title);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [mode, setMode] = useState<ProjectMode>(project.mode);
  const [input, setInput] = useState("");

  const {
    activeTab,
    followAgent,
    initWorkspace,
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

  // 初始化 store 文件
  useEffect(() => {
    initWorkspace(initialFiles);
  }, [project.id, initWorkspace, initialFiles]);

  const modeRef = useRef<ProjectMode>(mode);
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

  // 自动发送从首页带过来的 ?q= 初始需求：
  // 使用短定时器 + cleanup 取消，避免 React StrictMode 首次 mount/unmount 立即中断请求导致丢失
  const autoSentRef = useRef(false);
  useEffect(() => {
    if (!initialPrompt || autoSentRef.current || initialMessages.length > 0) {
      return;
    }

    const storageKey = `atoms_autosent_${project.id}`;
    if (typeof window !== "undefined" && sessionStorage.getItem(storageKey)) {
      window.history.replaceState(null, "", `/project/${project.id}`);
      return;
    }

    const timer = window.setTimeout(() => {
      if (autoSentRef.current) return;
      autoSentRef.current = true;
      sessionStorage.setItem(storageKey, "1");
      window.history.replaceState(null, "", `/project/${project.id}`);
      resetModifiedPaths();
      sendMessage({ text: initialPrompt });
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
          path
        ) {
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

  // 生成结束时切回预览并刷新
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
    }
  }, [status, clearStreaming, setActiveTab, refreshPreview]);

  // 自动滚动聊天容器内部到底部（不触发外层窗口滚动）
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop =
        messagesContainerRef.current.scrollHeight;
    }
  }, [messages.length, status]);

  const handleSend = (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || isBusy) return;
    if (!overrideText) setInput("");
    resetModifiedPaths();
    sendMessage({ text });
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

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      {/* 顶部栏 */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-sidebar/80 px-3 gap-2">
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
            size="icon-xs"
            onClick={() => toast.info("版本历史抽屉将在 P5 阶段接入")}
            title="版本历史"
          >
            <History className="size-3.5 text-muted-foreground" />
          </Button>
        </div>

        {/* 中部：预览 / 代码 Tab */}
        <div className="flex items-center rounded-lg border border-border bg-background/80 p-0.5">
          <button
            type="button"
            onClick={() => setActiveTab("preview")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              activeTab === "preview"
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Eye className="size-3.5" />
            预览
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("code")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              activeTab === "code"
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Code2 className="size-3.5" />
            代码
          </button>
        </div>

        {/* 右侧：跟随智能体 + 分享 + 发布 */}
        <div className="flex items-center gap-1.5">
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
            onClick={() => toast.info("分享功能将在 P8 阶段上线")}
            className="text-xs text-muted-foreground"
          >
            <Share2 className="size-3.5" />
            <span className="hidden md:inline">分享</span>
          </Button>
          <Button
            size="xs"
            onClick={() => toast.info("发布功能将在 P8 阶段上线")}
            className="bg-indigo-600 text-white hover:bg-indigo-500 text-xs"
          >
            <UploadCloud className="size-3.5" />
            发布
          </Button>
        </div>
      </header>

      {/* 主体左右分栏 */}
      <div className="flex flex-1 min-h-0">
        {/* 左侧对话区 */}
        <section className="flex w-full md:w-[420px] shrink-0 min-h-0 flex-col border-r border-border bg-background overflow-hidden">
          <div
            ref={messagesContainerRef}
            className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5"
          >
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center px-6 space-y-2.5">
                <div className="flex size-10 items-center justify-center rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
                  <Sparkles className="size-5" />
                </div>
                <p className="text-sm font-medium">开始与 Alex 对话</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  描述你想构建的应用或修改意见，Alex 会实时写入代码并在右侧渲染预览。
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <MessageItem
                  key={msg.id}
                  message={msg}
                  isStreamingMessage={isBusy && msg.id === lastAssistantId}
                  isLastAssistant={msg.id === lastAssistantId}
                  onOpenFile={handleOpenFile}
                  onSuggestionClick={(text) => handleSend(text)}
                />
              ))
            )}

            {isBusy && (
              <div className="flex items-center gap-2 text-xs text-indigo-300 px-1">
                <span className="size-2 rounded-full bg-indigo-400 animate-pulse" />
                <span>Alex 正在工作…</span>
              </div>
            )}
          </div>

          {/* 底部输入框 */}
          <div className="shrink-0 border-t border-border p-3 bg-sidebar/40">
            <div className="rounded-xl border border-border bg-card/90 focus-within:border-indigo-500/50 transition-colors">
              <textarea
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
                    ? "Alex 正在构建中…"
                    : "继续描述修改意见，例如：把主题改成深色模式…"
                }
                rows={3}
                disabled={isBusy}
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
                    ) : (
                      <>
                        <ClipboardList className="size-3 text-violet-400" />
                        计划
                      </>
                    )}
                    <ChevronDown className="size-3 text-muted-foreground" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuItem
                      onClick={() => setMode("build")}
                      className="flex flex-col items-start gap-0.5 py-2"
                    >
                      <span className="text-xs font-medium">构建模式</span>
                      <span className="text-[11px] text-muted-foreground">
                        Alex 直接修改代码并刷新预览
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setMode("plan")}
                      className="flex flex-col items-start gap-0.5 py-2"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-medium">
                        计划模式
                        <Badge className="h-4 px-1 text-[10px] bg-violet-500/20 text-violet-300 border-0">
                          P6
                        </Badge>
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        Emma 先出方案，确认后再构建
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
        <section className="hidden md:flex flex-1 min-w-0 flex-col">
          <SandpackPanel
            onFixError={(errText) =>
              handleSend(
                `预览运行出错，请检查导出/导入和代码逻辑并修复以下报错：\n\`\`\`\n${errText.slice(0, 1200)}\n\`\`\``
              )
            }
          />
        </section>
      </div>
    </div>
  );
}
