"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Clock,
  FolderKanban,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { Project, ProjectMode } from "@/server/db/schema";
import { deleteProject } from "@/server/actions/projects";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ProjectsViewProps {
  initialProjects: Project[];
}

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

export function ProjectsView({ initialProjects }: ProjectsViewProps) {
  const [projectList, setProjectList] = useState<Project[]>(initialProjects);
  const [query, setQuery] = useState("");
  const [modeFilter, setModeFilter] = useState<"all" | ProjectMode>("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projectList.filter((p) => {
      if (modeFilter !== "all" && p.mode !== modeFilter) return false;
      if (q && !p.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [projectList, query, modeFilter]);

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
      <Sidebar activeNav="projects" projects={projectList} />

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-5xl px-6 py-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">我的项目</h1>
              <p className="text-xs text-muted-foreground mt-1">
                共 {projectList.length} 个项目 · 点击任意卡片继续迭代或预览
              </p>
            </div>
            <Link href="/">
              <Button className="bg-indigo-600 text-white hover:bg-indigo-500">
                <Plus className="size-4" />
                新建项目
              </Button>
            </Link>
          </div>

          {/* 搜索与模式筛选 */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索项目名称…"
                className="pl-9 bg-card/70"
              />
            </div>

            <div className="flex items-center rounded-lg border border-border bg-card/60 p-0.5 text-xs">
              {(
                [
                  { id: "all", label: "全部" },
                  { id: "build", label: "构建模式" },
                  { id: "plan", label: "计划模式" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setModeFilter(item.id)}
                  className={`rounded-md px-3 py-1 transition-colors ${
                    modeFilter === item.id
                      ? "bg-muted text-foreground font-medium"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* 项目网格 */}
          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card/20 py-16 text-center">
              <FolderKanban className="size-9 mx-auto text-muted-foreground/50 mb-3" />
              <p className="text-sm text-muted-foreground">
                {projectList.length === 0
                  ? "还没有任何项目"
                  : "没有匹配的项目"}
              </p>
              <p className="text-xs text-muted-foreground/70 mt-1">
                {projectList.length === 0
                  ? "点击右上角“新建项目”开始你的第一个应用。"
                  : "尝试更换搜索关键词或筛选条件。"}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((project) => (
                <Link
                  key={project.id}
                  href={`/project/${project.id}`}
                  className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card/60 hover:border-indigo-500/40 hover:bg-card transition-all"
                >
                  <div
                    className={`h-28 w-full bg-gradient-to-br ${getGradientForId(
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
                  <div className="p-4 space-y-1.5">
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
          )}
        </div>
      </main>
    </div>
  );
}
