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
  Palette,
  RefreshCw,
  Smartphone,
  Sparkles,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { useWorkspaceStore } from "@/store/workspace-store";
import { exportProjectAsZip } from "@/lib/export-zip";
import { getSandpackDependencies } from "@/lib/sandpack-deps";
import { Button } from "@/components/ui/button";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import {
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from "@/components/liquid-glass/glass-button-group";
import { Switch } from "@/components/liquid-glass/controls/Switch";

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

export interface ThemePreset {
  id: string;
  name: string;
  swatch: string;
  description: string;
  prompt: string;
}

const THEME_PRESETS: ThemePreset[] = [
  {
    id: "dark-minimal",
    name: "暗黑极简",
    swatch: "from-neutral-900 to-indigo-600",
    description: "深邃黑灰底 + 靛蓝强调",
    prompt:
      "请保持所有现有功能与交互逻辑不变，将整个应用的视觉主题重设为「暗黑极简」风格：深灰黑背景（#0a0a0c）、克制的细边框卡片、高对比度浅色文字与靛蓝主按钮。",
  },
  {
    id: "warm-paper",
    name: "暖米纸张",
    swatch: "from-[#f6f1e7] to-[#2c2824]",
    description: "纸张质感 + 墨黑单色排版",
    prompt:
      "请保持所有现有功能与交互逻辑不变，将整个应用的视觉主题重设为「暖米纸张」编辑杂志风格：暖米白背景（#f6f1e7）、墨黑主文字（#1c1917）、细实线分割、克制小圆角与高雅排版层次。",
  },
  {
    id: "emerald-glass",
    name: "翡翠清透",
    swatch: "from-emerald-50 to-emerald-500",
    description: "明亮清透 + 翡翠绿点缀",
    prompt:
      "请保持所有现有功能与交互逻辑不变，将整个应用的视觉主题重设为「翡翠清透」现代浅色风格：极浅灰白底色、通透白卡片配柔和阴影、翡翠绿（emerald）主色与清新的标签徽章。",
  },
  {
    id: "cyber-neon",
    name: "赛博霓虹",
    swatch: "from-fuchsia-600 to-cyan-400",
    description: "暗紫霓虹 + 发光描边",
    prompt:
      "请保持所有现有功能与交互逻辑不变，将整个应用的视觉主题重设为「赛博霓虹」风格：深暗紫黑底色、半透明暗玻璃卡片、青色与洋红渐变高亮边框、等宽数字排版与微发光按钮反馈。",
  },
  {
    id: "ocean-aurora",
    name: "海洋极光",
    swatch: "from-slate-900 to-sky-400",
    description: "深海蓝调 + 极光渐变",
    prompt:
      "请保持所有现有功能与交互逻辑不变，将整个应用的视觉主题重设为「海洋极光」风格：深海蓝灰背景搭配柔和天蓝/青色渐变光晕、圆润毛玻璃卡片与清晰的信息层级。",
  },
];

/** 捕获 Sandpack 运行时或编译错误，并在右下角提供“让 Alex 修复”入口，同时支持自动修复闭环 */
function SandpackErrorOverlay({
  onFixError,
  disabled,
  autoFixEnabled,
  autoFixSignal,
  onAutoFixTriggered,
}: {
  onFixError?: (errorText: string, isAuto?: boolean) => void;
  disabled?: boolean;
  autoFixEnabled?: boolean;
  autoFixSignal?: number;
  onAutoFixTriggered?: () => void;
}) {
  const { sandpack, listen } = useSandpack();
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const autoFixedForSignalRef = useRef<number>(-1);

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

  // 自动修复闭环：开启后，每轮生成结束最多自动回传修复 1 次（防止死循环）
  useEffect(() => {
    if (
      !autoFixEnabled ||
      disabled ||
      !errorText ||
      !onFixError ||
      !autoFixSignal ||
      autoFixSignal <= 0 ||
      autoFixedForSignalRef.current === autoFixSignal
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (autoFixedForSignalRef.current === autoFixSignal) return;
      autoFixedForSignalRef.current = autoFixSignal;
      onAutoFixTriggered?.();
      onFixError(errorText, true);
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [
    autoFixEnabled,
    disabled,
    errorText,
    onFixError,
    autoFixSignal,
    onAutoFixTriggered,
  ]);

  if (!errorText || disabled) return null;

  return (
    <div className="absolute bottom-14 right-4 z-20 max-w-md rounded-xl border border-destructive/40 bg-background/95 backdrop-blur p-3 shadow-2xl space-y-2">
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
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] text-muted-foreground">
            {autoFixEnabled ? "已开启自动修复（每轮最多 1 次）" : "可点击一键修复"}
          </span>
          <Button
            size="xs"
            onClick={() => onFixError(errorText, false)}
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
  onApplyTheme,
  autoFixEnabled,
  onToggleAutoFix,
  autoFixSignal,
  publishedSlug,
  onOpenPublish,
}: {
  projectTitle?: string;
  onFixError?: (errorText: string, isAuto?: boolean) => void;
  onApplyTheme?: (preset: ThemePreset) => void;
  autoFixEnabled?: boolean;
  onToggleAutoFix?: () => void;
  autoFixSignal?: number;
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
  const [themeOpen, setThemeOpen] = useState(false);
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

  const sandpackDeps = useMemo(
    () => getSandpackDependencies(sandpackFiles),
    [sandpackFiles]
  );

  const codeLines = useMemo(() => currentCode.split("\n"), [currentCode]);

  return (
    <div className="flex h-full flex-col bg-background">
      {/* 预览区：保持挂载避免切 Tab 时 Sandpack 重启 */}
      <div
        className={`flex-1 flex flex-col min-h-0 ${
          activeTab === "preview" ? "flex" : "hidden"
        }`}
      >
        {/* 预览工具栏（液态玻璃工具条 + 液态玻璃开关） */}
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-card/40 px-3 gap-2">
          <GlassButtonGroup
            aria-label="预览设备与刷新"
            size="sm"
            material="tinted"
            className="bg-neutral-800 text-neutral-100"
          >
            <GlassButtonGroupItem
              aria-label="桌面视图"
              onClick={() => setDeviceMode("desktop")}
              className={deviceMode === "desktop" ? "text-indigo-300" : "text-neutral-400"}
            >
              <Monitor className="size-3.5" />
            </GlassButtonGroupItem>
            <GlassButtonGroupItem
              aria-label="移动端视图"
              onClick={() => setDeviceMode("mobile")}
              className={deviceMode === "mobile" ? "text-indigo-300" : "text-neutral-400"}
            >
              <Smartphone className="size-3.5" />
            </GlassButtonGroupItem>
            <GlassButtonGroupSeparator />
            <GlassButtonGroupItem
              aria-label="重新加载预览"
              onClick={refreshPreview}
            >
              <RefreshCw className="size-3.5" />
            </GlassButtonGroupItem>
          </GlassButtonGroup>

          <div className="hidden sm:flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background/80 px-2.5 py-0.5 font-mono">
              /
            </span>
          </div>

          <div className="flex items-center gap-3">
            {onToggleAutoFix && (
              <Switch
                size="sm"
                theme="dark"
                color="#10b981"
                label="自动修复"
                labelSide="left"
                checked={Boolean(autoFixEnabled)}
                onChange={() => onToggleAutoFix()}
              />
            )}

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
                  dependencies: sandpackDeps,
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
                  autoFixEnabled={autoFixEnabled}
                  autoFixSignal={autoFixSignal}
                  onAutoFixTriggered={() =>
                    toast.info("检测到预览报错，已自动交由 Alex 修复…")
                  }
                />
              </SandpackProvider>
            )}
          </div>

          {isGenerating ? (
            <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full border border-indigo-500/40 bg-background/90 backdrop-blur px-3.5 py-1.5 text-xs text-indigo-200 shadow-lg">
              <Sparkles className="size-3.5 text-indigo-400 animate-pulse" />
              Alex 正在更新代码，完成后将自动刷新预览…
            </div>
          ) : (
            onApplyTheme &&
            Object.keys(sandpackFiles).length > 0 && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
                {themeOpen && (
                  <div className="w-72 rounded-xl border border-border bg-popover/95 backdrop-blur p-2 shadow-2xl space-y-1">
                    <div className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
                      一键切换视觉主题（由 Alex 定向重绘）
                    </div>
                    {THEME_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setThemeOpen(false);
                          onApplyTheme(preset);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-muted transition-colors"
                      >
                        <span
                          className={`size-5 shrink-0 rounded-md bg-gradient-to-br ${preset.swatch} border border-white/15`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-foreground">
                            {preset.name}
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            {preset.description}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                <GlassButton
                  size="md"
                  material="clear"
                  tint={0.28}
                  icon={<Palette className="size-4" />}
                  iconPosition="start"
                  onClick={() => setThemeOpen((v) => !v)}
                >
                  设计主题
                </GlassButton>
              </div>
            )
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
