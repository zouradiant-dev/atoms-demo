"use client";

import Link from "next/link";
import { FolderKanban, Home, Sparkles } from "lucide-react";
import type { Project } from "@/server/db/schema";
import { Badge } from "@/components/ui/badge";

interface SidebarProps {
  activeNav: "home" | "projects";
  projects: Project[];
}

export function Sidebar({ activeNav, projects }: SidebarProps) {
  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
      <div className="flex h-14 items-center gap-2.5 px-4 border-b border-sidebar-border">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex size-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
            <Sparkles className="size-4" />
          </div>
          <span className="font-semibold tracking-tight text-sm">Atoms Demo</span>
        </Link>
        <Badge variant="secondary" className="ml-auto text-[10px] px-1.5 py-0">
          Beta
        </Badge>
      </div>

      <nav className="p-2.5 space-y-1">
        <Link
          href="/"
          className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
            activeNav === "home"
              ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
              : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
          }`}
        >
          <Home className="size-4" />
          首页
        </Link>
        <Link
          href="/projects"
          className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
            activeNav === "projects"
              ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
              : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
          }`}
        >
          <FolderKanban className="size-4" />
          项目
          <span className="ml-auto text-xs text-muted-foreground">
            {projects.length}
          </span>
        </Link>
      </nav>

      <div className="mt-4 px-4 text-xs font-medium text-muted-foreground">
        最近项目
      </div>
      <div className="flex-1 overflow-y-auto p-2.5 space-y-0.5">
        {projects.length === 0 ? (
          <p className="px-2 py-3 text-xs text-muted-foreground/70">
            还没有项目，输入想法开始创建吧。
          </p>
        ) : (
          projects.slice(0, 10).map((project) => (
            <Link
              key={project.id}
              href={`/project/${project.id}`}
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground transition-colors truncate"
            >
              <span className="size-1.5 shrink-0 rounded-full bg-indigo-400/70" />
              <span className="truncate">{project.title}</span>
            </Link>
          ))
        )}
      </div>

      <div className="border-t border-sidebar-border p-3 text-[11px] text-muted-foreground">
        匿名访客模式 · 无需注册
      </div>
    </aside>
  );
}
