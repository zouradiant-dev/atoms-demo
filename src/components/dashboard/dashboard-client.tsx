"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUp,
  ChevronDown,
  Clock,
  Compass,
  ExternalLink,
  FileText,
  FolderKanban,
  Loader2,
  Palette,
  Paperclip,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
  ClipboardList,
  Database,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Project, ProjectMode } from "@/server/db/schema";
import {
  createProject,
  deleteProject,
  type PublishedProjectSummary,
} from "@/server/actions/projects";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface AttachedDoc {
  name: string;
  content: string;
  size: number;
}

const STYLE_CHIPS = [
  { id: "dark-minimal", name: "暗黑极简", desc: "深灰黑底 + 靛蓝点缀" },
  { id: "warm-paper", name: "暖米纸张", desc: "纸张质感 + 墨黑单色" },
  { id: "emerald-glass", name: "翡翠清透", desc: "清新浅色 + 翡翠绿" },
  { id: "cyber-neon", name: "赛博霓虹", desc: "暗紫玻璃 + 霓虹描边" },
] as const;

const MAX_DOC_BYTES = 20 * 1024;
const MAX_DOC_CHARS = 2800;

interface DashboardClientProps {
  initialProjects: Project[];
  publishedProjects: PublishedProjectSummary[];
  dbConfigured: boolean;
}

const EXAMPLE_PROMPTS = [
  {
    title: "极简待办清单",
    tag: "效率工具",
    prompt:
      "做一个极简风格的待办事项应用，支持添加、完成、筛选、删除任务，支持优先级标签，数据保存在 localStorage。",
  },
  {
    title: "专注番茄钟",
    tag: "时间管理",
    prompt:
      "做一个深色质感番茄钟应用，支持 25 分钟专注与 5 分钟休息倒计时、圆形进度环、自定义时长、完成统计与本地记录。",
  },
  {
    title: "个人作品集",
    tag: "展示网站",
    prompt:
      "做一个现代极简的独立开发者个人作品集页面，包含个人简介、精选项目卡片、技术栈标签和联系区块，支持暗色/亮色切换。",
  },
  {
    title: "轻量记账本",
    tag: "生活记录",
    prompt:
      "做一个轻量日常记账本应用，支持快速记录收入与支出、分类图标、本月收支汇总与分类占比条形图，数据保存在本地。",
  },
];

const CARD_GRADIENTS = [
  "from-indigo-500/25 via-violet-500/15 to-transparent",
  "from-emerald-500/25 via-teal-500/15 to-transparent",
  "from-amber-500/25 via-orange-500/15 to-transparent",
  "from-sky-500/25 via-cyan-500/15 to-transparent",
  "from-rose-500/25 via-pink-500/15 to-transparent",
];

function getGradientForId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return CARD_GRADIENTS[hash % CARD_GRADIENTS.length];
}

function formatRelativeTime(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "刚刚";
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} 小时前`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay} 天前`;
  return date.toLocaleDateString("zh-CN");
}

export function DashboardClient({
  initialProjects,
  publishedProjects,
  dbConfigured,
}: DashboardClientProps) {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<ProjectMode>("build");
  const [projectList, setProjectList] = useState<Project[]>(initialProjects);
  const [showcaseTab, setShowcaseTab] = useState<"mine" | "discover">(
    initialProjects.length === 0 && publishedProjects.length > 0
      ? "discover"
      : "mine"
  );
  const [isCreating, startCreate] = useTransition();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [attachedDoc, setAttachedDoc] = useState<AttachedDoc | null>(null);
  const [selectedStyle, setSelectedStyle] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > MAX_DOC_BYTES) {
      toast.error("单个参考文档不能超过 20KB，请精简后再上传");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === "string" ? reader.result : "";
      if (!raw.trim()) {
        toast.error("文件内容为空");
        return;
      }
      const trimmed =
        raw.length > MAX_DOC_CHARS
          ? `${raw.slice(0, MAX_DOC_CHARS)}\n...(已截断超出部分)`
          : raw;
      setAttachedDoc({ name: file.name, content: trimmed, size: file.size });
      toast.success(`已附加参考文档：${file.name}`);
    };
    reader.onerror = () => toast.error("读取文件失败");
    reader.readAsText(file, "utf-8");
  };

  const handleSubmit = () => {
    const trimmed = prompt.trim();
    if ((!trimmed && !attachedDoc) || isCreating) return;

    const baseText = trimmed || `请根据参考文档「${attachedDoc?.name}」构建对应的 Web 应用`;
    const styleNote = selectedStyle
      ? `\n\n视觉风格要求：采用「${selectedStyle}」风格进行设计。`
      : "";
    const docNote = attachedDoc
      ? `\n\n参考文档（${attachedDoc.name}）：\n\`\`\`\n${attachedDoc.content}\n\`\`\``
      : "";
    const fullPrompt = `${baseText}${styleNote}${docNote}`.slice(0, 3900);

    startCreate(async () => {
      const res = await createProject(baseText, mode);
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      try {
        sessionStorage.setItem(`atoms_pending_prompt_${res.id}`, fullPrompt);
      } catch {
        // 忽略存储异常，回退到 URL 传参
      }
      router.push(
        attachedDoc
          ? `/project/${res.id}?auto=1`
          : `/project/${res.id}?q=${encodeURIComponent(fullPrompt)}`
      );
    });
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (deletingId) return;

    setDeletingId(id);
    const res = await deleteProject(id);
    setDeletingId(null);

    if ("error" in res) {
      toast.error(res.error);
      return;
    }
    setProjectList((prev) => prev.filter((p) => p.id !== id));
    toast.success("已删除项目");
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <Sidebar activeNav="home" projects={projectList} />

      {/* 右侧主内容区 */}
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl px-5 py-14 md:py-20">
          {!dbConfigured && (
            <div className="mb-8 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              <Database className="size-4 shrink-0 mt-0.5 text-amber-400" />
              <div className="space-y-0.5">
                <p className="font-medium">数据库尚未连接</p>
                <p className="text-amber-200/80">
                  请在项目根目录创建 <code className="rounded bg-black/30 px-1 py-0.5">.env.local</code> 并填写{" "}
                  <code className="rounded bg-black/30 px-1 py-0.5">DATABASE_URL</code>，然后运行{" "}
                  <code className="rounded bg-black/30 px-1 py-0.5">pnpm db:push</code> 以启用项目持久化。
                </p>
              </div>
            </div>
          )}

          {/* Hero */}
          <section className="text-center space-y-3 mb-8">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-3 py-1 text-xs text-muted-foreground">
              <Sparkles className="size-3.5 text-indigo-400" />
              AI 智能体驱动 · 实时可视化预览
            </div>
            <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">
              你想创造什么？
            </h1>
            <p className="text-sm text-muted-foreground max-w-lg mx-auto">
              用一句话描述你的想法，由 Emma（产品经理）、Alex（工程师）与 Bob（架构与 QA）协作规划、构建并审查可运行的应用。
            </p>
          </section>

          {/* 大圆角主输入框 */}
          <section className="rounded-2xl border border-border bg-card/90 shadow-2xl shadow-black/30 focus-within:border-indigo-500/50 transition-colors">
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.txt,.json,.csv,text/plain,text/markdown,application/json"
              onChange={handleFileChange}
              className="hidden"
            />

            {(attachedDoc || selectedStyle) && (
              <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
                {attachedDoc && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-2.5 py-1 text-xs text-indigo-200">
                    <FileText className="size-3.5 text-indigo-400" />
                    <span className="max-w-[180px] truncate">{attachedDoc.name}</span>
                    <span className="text-[10px] text-indigo-300/70">
                      {(attachedDoc.size / 1024).toFixed(1)}KB
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachedDoc(null)}
                      className="ml-0.5 text-indigo-300 hover:text-white"
                      aria-label="移除文档"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                )}
                {selectedStyle && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/35 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-200">
                    <Palette className="size-3.5 text-violet-400" />
                    <span>风格：{selectedStyle}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedStyle(null)}
                      className="ml-0.5 text-violet-300 hover:text-white"
                      aria-label="移除风格"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                )}
              </div>
            )}

            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={
                mode === "build"
                  ? "请 Alex 为你构建一个应用，例如：做一个支持本地存储的极简待办事项应用…"
                  : "让 Emma 先拆解产品计划，你确认后再交由 Alex 构建…"
              }
              rows={4}
              disabled={isCreating}
              className="w-full resize-none bg-transparent px-5 pt-4 pb-2 text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none"
            />

            <div className="flex items-center justify-between px-3.5 pb-3 pt-1">
              {/* 左下角 + 真实快捷菜单（上传参考文档 / 视觉风格 / 切换计划模式） */}
              <div className="flex items-center gap-1.5">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors outline-none"
                    aria-label="更多构建选项"
                  >
                    <Plus className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-60">
                    <DropdownMenuItem
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-2 py-2"
                    >
                      <Paperclip className="size-3.5 text-indigo-400" />
                      <div className="flex flex-col">
                        <span className="text-xs font-medium">上传参考文档</span>
                        <span className="text-[10px] text-muted-foreground">
                          支持 .md / .txt / .json / .csv（≤20KB）
                        </span>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() =>
                        setMode((m) => (m === "plan" ? "build" : "plan"))
                      }
                      className="flex items-center gap-2 py-2"
                    >
                      <ClipboardList className="size-3.5 text-violet-400" />
                      <div className="flex flex-col">
                        <span className="text-xs font-medium">
                          {mode === "plan" ? "切回构建模式" : "开启计划模式（Emma）"}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          先输出可勾选的产品方案再编码
                        </span>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="text-[10px] text-muted-foreground font-normal">
                        预设视觉风格
                      </DropdownMenuLabel>
                      {STYLE_CHIPS.map((s) => (
                        <DropdownMenuItem
                          key={s.id}
                          onClick={() => setSelectedStyle(s.name)}
                          className="flex items-center justify-between py-1.5 text-xs"
                        >
                          <span className="flex items-center gap-1.5">
                            <Palette className="size-3 text-muted-foreground" />
                            {s.name}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            {s.desc}
                          </span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {/* 右下角模式切换 + 发送按钮 */}
              <div className="flex items-center gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background/70 px-2.5 text-xs font-medium text-foreground hover:bg-muted transition-colors outline-none">
                    {mode === "build" ? (
                      <>
                        <Wand2 className="size-3.5 text-indigo-400" />
                        构建
                      </>
                    ) : (
                      <>
                        <ClipboardList className="size-3.5 text-violet-400" />
                        计划
                      </>
                    )}
                    <ChevronDown className="size-3.5 text-muted-foreground" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-60">
                    <DropdownMenuItem
                      onClick={() => setMode("build")}
                      className="flex flex-col items-start gap-0.5 py-2"
                    >
                      <div className="flex items-center gap-1.5 font-medium text-xs">
                        <Wand2 className="size-3.5 text-indigo-400" />
                        构建模式
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        Alex 直接动手编写代码，适合明确需求
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setMode("plan")}
                      className="flex flex-col items-start gap-0.5 py-2"
                    >
                      <div className="flex items-center gap-1.5 font-medium text-xs">
                        <ClipboardList className="size-3.5 text-violet-400" />
                        计划模式
                        <Badge className="ml-1 h-4 px-1 text-[10px] bg-violet-500/20 text-violet-300 border-0">
                          新
                        </Badge>
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        Emma 先规划并列出功能，确认后构建
                      </span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Button
                  size="icon"
                  onClick={handleSubmit}
                  disabled={(!prompt.trim() && !attachedDoc) || isCreating}
                  className="size-8 rounded-lg bg-foreground text-background hover:bg-foreground/90"
                  aria-label="发送"
                >
                  {isCreating ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ArrowUp className="size-4" />
                  )}
                </Button>
              </div>
            </div>
          </section>

          {/* 4 个示例提示词卡片 */}
          <section className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {EXAMPLE_PROMPTS.map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => setPrompt(item.prompt)}
                className="group text-left rounded-xl border border-border/80 bg-card/40 p-3.5 hover:border-indigo-500/40 hover:bg-card/90 transition-all"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-foreground group-hover:text-indigo-300 transition-colors">
                    {item.title}
                  </span>
                  <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                    {item.tag}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                  {item.prompt}
                </p>
              </button>
            ))}
          </section>

          {/* 我的项目 / 发现广场 */}
          <section id="my-projects" className="mt-14">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-1 rounded-lg border border-border bg-card/60 p-0.5">
                <button
                  type="button"
                  onClick={() => setShowcaseTab("mine")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    showcaseTab === "mine"
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <FolderKanban className="size-3.5" />
                  我的项目
                  <span className="text-[10px] text-muted-foreground">
                    {projectList.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowcaseTab("discover")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    showcaseTab === "discover"
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Compass className="size-3.5 text-indigo-400" />
                  发现
                  <span className="text-[10px] text-muted-foreground">
                    {publishedProjects.length}
                  </span>
                </button>
              </div>

              {showcaseTab === "mine" ? (
                <Link
                  href="/projects"
                  className="inline-flex items-center gap-1 text-xs text-indigo-300 hover:text-indigo-200 transition-colors"
                >
                  查看全部
                  <ArrowRight className="size-3.5" />
                </Link>
              ) : (
                <span className="text-xs text-muted-foreground">
                  已公开发布的应用 · 点击即刻免登录体验
                </span>
              )}
            </div>

            {showcaseTab === "mine" ? (
              projectList.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-card/20 py-12 text-center">
                  <FolderKanban className="size-8 mx-auto text-muted-foreground/50 mb-2.5" />
                  <p className="text-sm text-muted-foreground">还没有项目</p>
                  <p className="text-xs text-muted-foreground/70 mt-1">
                    点击上方示例卡片，或在输入框里描述你的第一个应用。
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {projectList.map((project) => (
                    <Link
                      key={project.id}
                      href={`/project/${project.id}`}
                      className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card/60 hover:border-indigo-500/40 hover:bg-card transition-all"
                    >
                      <div
                        className={`h-24 w-full bg-gradient-to-br ${getGradientForId(
                          project.id
                        )} border-b border-border/60 p-3 flex items-start justify-between`}
                      >
                        <Badge
                          variant="secondary"
                          className="text-[10px] bg-background/70 backdrop-blur"
                        >
                          {project.mode === "plan" ? "计划模式" : "构建模式"}
                        </Badge>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, project.id)}
                          disabled={deletingId === project.id}
                          aria-label="删除项目"
                          className="opacity-0 group-hover:opacity-100 rounded-md p-1.5 text-muted-foreground hover:bg-destructive/20 hover:text-destructive transition-all"
                        >
                          {deletingId === project.id ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="size-3.5" />
                          )}
                        </button>
                      </div>
                      <div className="p-3.5 space-y-1.5">
                        <h3 className="text-sm font-medium truncate group-hover:text-indigo-300 transition-colors">
                          {project.title}
                        </h3>
                        <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Clock className="size-3" />
                          <span>更新于 {formatRelativeTime(project.updatedAt)}</span>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )
            ) : publishedProjects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card/20 py-12 text-center">
                <Compass className="size-8 mx-auto text-muted-foreground/50 mb-2.5" />
                <p className="text-sm text-muted-foreground">暂无公开发布的作品</p>
                <p className="text-xs text-muted-foreground/70 mt-1">
                  在工作台右上角点击「发布」即可将你的应用展示在这里。
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {publishedProjects.map((item) => (
                  <a
                    key={item.id}
                    href={`/p/${item.publishedSlug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card/60 hover:border-indigo-500/40 hover:bg-card transition-all"
                  >
                    <div
                      className={`h-24 w-full bg-gradient-to-br ${getGradientForId(
                        item.id
                      )} border-b border-border/60 p-3 flex items-start justify-between`}
                    >
                      <Badge className="text-[10px] bg-emerald-500/20 text-emerald-300 border-0 backdrop-blur">
                        已发布
                      </Badge>
                      <span className="inline-flex items-center gap-1 rounded-md bg-background/70 px-2 py-0.5 text-[10px] text-muted-foreground group-hover:text-foreground transition-colors">
                        体验应用
                        <ExternalLink className="size-3" />
                      </span>
                    </div>
                    <div className="p-3.5 space-y-1.5">
                      <h3 className="text-sm font-medium truncate group-hover:text-indigo-300 transition-colors">
                        {item.title}
                      </h3>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="size-3" />
                          {formatRelativeTime(item.updatedAt)}
                        </span>
                        <span className="font-mono text-[10px] text-muted-foreground/80">
                          /p/{item.publishedSlug}
                        </span>
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
