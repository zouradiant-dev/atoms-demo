"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  SandpackProvider,
  SandpackPreview,
  useSandpack,
} from "@codesandbox/sandpack-react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Folder,
  FolderOpen,
  Loader2,
  Monitor,
  RefreshCw,
  Smartphone,
  Sparkles,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { useWorkspaceStore } from "@/store/workspace-store";
import { exportProjectAsZip } from "@/lib/export-zip";
import { Button } from "@/components/ui/button";

interface TreeNode {
  name: string;
  path: string;
  isDir: boolean;
  children: TreeNode[];
}

function buildFileTree(paths: string[]): TreeNode[] {
  const root: TreeNode[] = [];

  for (const rawPath of paths.sort()) {
    const clean = rawPath.replace(/^\/+/, "");
    const parts = clean.split("/");
    let current = root;
    let acc = "";

    parts.forEach((part, idx) => {
      acc += `/${part}`;
      const isDir = idx < parts.length - 1;
      let existing = current.find((n) => n.name === part && n.isDir === isDir);
      if (!existing) {
        existing = { name: part, path: acc, isDir, children: [] };
        current.push(existing);
      }
      current = existing.children;
    });
  }

  const sortNodes = (nodes: TreeNode[]): TreeNode[] =>
    nodes
      .sort((a, b) => {
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .map((n) => ({ ...n, children: sortNodes(n.children) }));

  return sortNodes(root);
}

function FileTreeItem({
  node,
  depth,
  activeFile,
  modifiedSet,
  streamingSet,
  onSelect,
}: {
  node: TreeNode;
  depth: number;
  activeFile: string;
  modifiedSet: Set<string>;
  streamingSet: Set<string>;
  onSelect: (path: string) => void;
}) {
  const [open, setOpen] = useState(true);

  if (node.isDir) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
          className="flex w-full items-center gap-1.5 rounded-md py-1.5 pr-2 text-xs text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors"
        >
          {open ? (
            <ChevronDown className="size-3.5 shrink-0" />
          ) : (
            <ChevronRight className="size-3.5 shrink-0" />
          )}
          {open ? (
            <FolderOpen className="size-3.5 shrink-0 text-indigo-400/80" />
          ) : (
            <Folder className="size-3.5 shrink-0 text-indigo-400/80" />
          )}
          <span className="truncate">{node.name}</span>
        </button>
        {open &&
          node.children.map((child) => (
            <FileTreeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              activeFile={activeFile}
              modifiedSet={modifiedSet}
              streamingSet={streamingSet}
              onSelect={onSelect}
            />
          ))}
      </div>
    );
  }

  const isActive = activeFile === node.path;
  const isStreaming = streamingSet.has(node.path);
  const isModified = modifiedSet.has(node.path);

  return (
    <button
      type="button"
      onClick={() => onSelect(node.path)}
      style={{ paddingLeft: `${depth * 12 + 22}px` }}
      className={`flex w-full items-center gap-1.5 rounded-md py-1.5 pr-2 text-xs transition-colors ${
        isActive
          ? "bg-indigo-500/20 text-indigo-200 font-medium"
          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
      }`}
    >
      <FileCode2
        className={`size-3.5 shrink-0 ${
          isStreaming ? "text-indigo-400 animate-pulse" : "text-muted-foreground"
        }`}
      />
      <span className="truncate flex-1 text-left">{node.name}</span>
      {isStreaming ? (
        <span className="size-1.5 rounded-full bg-indigo-400 animate-ping" />
      ) : isModified ? (
        <span className="text-[10px] font-mono text-amber-400">M</span>
      ) : null}
    </button>
  );
}

/** 捕获 Sandpack 运行时或编译错误，并在右下角提供“让 Alex 修复”入口 */
function SandpackErrorOverlay({
  onFixError,
  disabled,
}: {
  onFixError?: (errorText: string) => void;
  disabled?: boolean;
}) {
  const { sandpack, listen } = useSandpack();
  const [runtimeError, setRuntimeError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = listen((msg) => {
      if (msg.type === "action" && msg.action === "show-error") {
        const title = "title" in msg && typeof msg.title === "string" ? msg.title : "";
        const message = "message" in msg && typeof msg.message === "string" ? msg.message : "";
        const path = "path" in msg && typeof msg.path === "string" ? msg.path : "";
        const line = "line" in msg && typeof msg.line === "number" ? `:${msg.line}` : "";
        const formatted = [path ? `${path}${line}` : "", title, message]
          .filter(Boolean)
          .join(" — ");
        if (formatted) setRuntimeError(formatted);
      } else if (msg.type === "done" || msg.type === "success") {
        setRuntimeError(null);
      }
    });
    return () => unsubscribe();
  }, [listen]);

  const errorText = sandpack.error?.message || runtimeError;
  if (!errorText || disabled) return null;

  return (
    <div className="absolute bottom-4 right-4 z-20 max-w-md rounded-xl border border-destructive/40 bg-background/95 backdrop-blur p-3 shadow-2xl space-y-2">
      <div className="flex items-start gap-2 text-xs text-destructive">
        <AlertTriangle className="size-4 shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">预览运行出错</p>
          <p className="mt-0.5 font-mono text-[11px] text-destructive/90 line-clamp-3 break-all">
            {errorText}
          </p>
        </div>
      </div>
      {onFixError && (
        <div className="flex justify-end">
          <Button
            size="xs"
            onClick={() => onFixError(errorText)}
            className="bg-indigo-600 text-white hover:bg-indigo-500 text-xs"
          >
            <Wrench className="size-3" />
            让 Alex 修复
          </Button>
        </div>
      )}
    </div>
  );
}

export function SandpackPanel({
  projectTitle,
  onFixError,
  publishedSlug,
  onOpenPublish,
}: {
  projectTitle?: string;
  onFixError?: (errorText: string) => void;
  publishedSlug?: string | null;
  onOpenPublish?: () => void;
}) {
  const {
    files,
    streamingFiles,
    modifiedPaths,
    activeFile,
    activeTab,
    deviceMode,
    isGenerating,
    previewKey,
    setActiveFile,
    setDeviceMode,
    refreshPreview,
  } = useWorkspaceStore();

  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);
  const codeContainerRef = useRef<HTMLDivElement | null>(null);

  const displayFiles = useMemo(
    () => ({ ...files, ...streamingFiles }),
    [files, streamingFiles]
  );

  const tree = useMemo(
    () => buildFileTree(Object.keys(displayFiles)),
    [displayFiles]
  );

  const modifiedSet = useMemo(() => new Set(modifiedPaths), [modifiedPaths]);
  const streamingSet = useMemo(
    () => new Set(Object.keys(streamingFiles)),
    [streamingFiles]
  );

  const currentCode = displayFiles[activeFile] ?? "";
  const isCurrentStreaming = streamingSet.has(activeFile);

  // 流式写入当前文件时仅滚动代码容器内部，避免 scrollIntoView 拉动整个视口
  useEffect(() => {
    if (isCurrentStreaming && activeTab === "code" && codeContainerRef.current) {
      codeContainerRef.current.scrollTop = codeContainerRef.current.scrollHeight;
    }
  }, [currentCode, isCurrentStreaming, activeTab]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(currentCode);
      setCopied(true);
      toast.success(`已复制 ${activeFile}`);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("复制失败");
    }
  };

  const handleExportZip = async () => {
    if (exporting || Object.keys(displayFiles).length === 0) return;
    setExporting(true);
    try {
      await exportProjectAsZip(projectTitle || "atoms-app", displayFiles);
      toast.success("已导出 Vite 工程压缩包，解压后运行 npm install && npm run dev 即可启动");
    } catch (err) {
      console.error("[exportZip] failed:", err);
      toast.error("导出项目失败，请重试");
    } finally {
      setExporting(false);
    }
  };

  const sandpackFiles = useMemo(() => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(files)) {
      out[k] = v;
    }
    return out;
  }, [files]);

  const codeLines = useMemo(() => currentCode.split("\n"), [currentCode]);

  return (
    <div className="flex h-full flex-col bg-background">
      {/* 预览区：保持挂载避免切 Tab 时 Sandpack 重启 */}
      <div
        className={`flex-1 flex flex-col min-h-0 ${
          activeTab === "preview" ? "flex" : "hidden"
        }`}
      >
        {/* 预览工具栏 */}
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-border bg-card/40 px-3">
          <div className="flex items-center gap-1">
            <Button
              variant={deviceMode === "desktop" ? "secondary" : "ghost"}
              size="icon-xs"
              onClick={() => setDeviceMode("desktop")}
              title="桌面视图"
            >
              <Monitor className="size-3.5" />
            </Button>
            <Button
              variant={deviceMode === "mobile" ? "secondary" : "ghost"}
              size="icon-xs"
              onClick={() => setDeviceMode("mobile")}
              title="移动端视图"
            >
              <Smartphone className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={refreshPreview}
              title="重新加载预览"
            >
              <RefreshCw className="size-3.5" />
            </Button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background/80 px-2.5 py-0.5 font-mono">
              /
            </span>
          </div>

          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              if (publishedSlug) {
                window.open(`/p/${publishedSlug}`, "_blank", "noopener,noreferrer");
              } else if (onOpenPublish) {
                toast.info("请先发布应用以获取公开访问链接");
                onOpenPublish();
              }
            }}
            className="text-xs text-muted-foreground"
          >
            <ExternalLink className="size-3.5" />
            新标签页
          </Button>
        </div>

        {/* Sandpack 容器 */}
        <div className="relative z-0 isolate flex-1 min-h-0 overflow-hidden bg-neutral-950 flex justify-center">
          <div
            className={`h-full transition-all duration-200 ${
              deviceMode === "mobile"
                ? "w-[390px] max-w-full border-x border-border shadow-2xl"
                : "w-full"
            }`}
          >
            {Object.keys(sandpackFiles).length === 0 ? (
              <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                正在加载项目预览…
              </div>
            ) : (
              <SandpackProvider
                key={previewKey}
                template="react-ts"
                theme="dark"
                files={sandpackFiles}
                options={{
                  externalResources: ["https://cdn.tailwindcss.com"],
                  autorun: true,
                  autoReload: true,
                }}
                customSetup={{
                  dependencies: {
                    "lucide-react": "latest",
                    clsx: "latest",
                    "date-fns": "latest",
                  },
                }}
                className="!h-full !w-full"
              >
                <SandpackPreview
                  showOpenInCodeSandbox={false}
                  showRefreshButton={false}
                  className="!h-full !w-full"
                />
                <SandpackErrorOverlay
                  onFixError={onFixError}
                  disabled={isGenerating}
                />
              </SandpackProvider>
            )}
          </div>

          {isGenerating && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full border border-indigo-500/40 bg-background/90 backdrop-blur px-3.5 py-1.5 text-xs text-indigo-200 shadow-lg">
              <Sparkles className="size-3.5 text-indigo-400 animate-pulse" />
              Alex 正在更新代码，完成后将自动刷新预览…
            </div>
          )}
        </div>
      </div>

      {/* 代码区：文件树 + 实时流式代码查看器 */}
      <div
        className={`flex-1 flex min-h-0 overflow-hidden ${
          activeTab === "code" ? "flex" : "hidden"
        }`}
      >
        {/* 左侧文件树 */}
        <div className="w-56 shrink-0 min-h-0 border-r border-border bg-sidebar/60 flex flex-col overflow-hidden">
          <div className="h-10 shrink-0 border-b border-border px-3 flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>文件列表</span>
            <span className="text-[10px]">{Object.keys(displayFiles).length}</span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-1.5">
            {tree.map((node) => (
              <FileTreeItem
                key={node.path}
                node={node}
                depth={0}
                activeFile={activeFile}
                modifiedSet={modifiedSet}
                streamingSet={streamingSet}
                onSelect={setActiveFile}
              />
            ))}
          </div>
          <div className="shrink-0 border-t border-border p-2">
            <Button
              variant="outline"
              size="sm"
              disabled={exporting || Object.keys(displayFiles).length === 0}
              onClick={handleExportZip}
              className="w-full justify-center text-xs"
            >
              {exporting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Download className="size-3.5" />
              )}
              导出项目
            </Button>
          </div>
        </div>

        {/* 右侧代码展示 */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[#0d0f14]">
          <div className="h-10 shrink-0 border-b border-border px-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-mono text-foreground truncate">
              <FileCode2 className="size-3.5 text-indigo-400 shrink-0" />
              <span className="truncate">{activeFile}</span>
              {isCurrentStreaming && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-sans text-indigo-300">
                  <span className="size-1.5 rounded-full bg-indigo-400 animate-pulse" />
                  正在写入…
                </span>
              )}
            </div>
            <Button
              variant="ghost"
              size="xs"
              onClick={handleCopyCode}
              className="text-xs text-muted-foreground"
            >
              {copied ? (
                <Check className="size-3.5 text-emerald-400" />
              ) : (
                <Copy className="size-3.5" />
              )}
              {copied ? "已复制" : "复制"}
            </Button>
          </div>

          <div
            ref={codeContainerRef}
            className="flex-1 min-h-0 overflow-y-auto"
          >
            <div className="p-4 font-mono text-[12.5px] leading-6 text-neutral-200">
              {codeLines.map((line, idx) => (
                <div key={idx} className="flex hover:bg-white/[0.03]">
                  <span className="w-10 shrink-0 select-none pr-4 text-right text-neutral-600">
                    {idx + 1}
                  </span>
                  <pre className="flex-1 whitespace-pre-wrap break-all">
                    {line || " "}
                  </pre>
                </div>
              ))}
              {isCurrentStreaming && (
                <span className="ml-10 inline-block h-4 w-2 bg-indigo-400 animate-pulse" />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
