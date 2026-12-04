"use client";

import { useState } from "react";
import {
  Check,
  ClipboardList,
  FileCode2,
  Layout,
  Loader2,
  Palette,
  Play,
  MessageSquarePlus,
} from "lucide-react";
import type { ProductPlan } from "@/server/agents/prompts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface PlanCardProps {
  plan: Partial<ProductPlan>;
  isStreaming: boolean;
  canApprove: boolean;
  onApprove: (excludedFeatures: string[]) => void;
  onRequestRevision: () => void;
}

export function PlanCard({
  plan,
  isStreaming,
  canApprove,
  onApprove,
  onRequestRevision,
}: PlanCardProps) {
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [approved, setApproved] = useState(false);

  const features = Array.isArray(plan.features) ? plan.features : [];
  const pages = Array.isArray(plan.pages) ? plan.pages : [];
  const files = Array.isArray(plan.files) ? plan.files : [];

  const toggleFeature = (name: string) => {
    if (!canApprove || approved || isStreaming) return;
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(name)) {
        next.delete(name);
      } else {
        next.add(name);
      }
      return next;
    });
  };

  const handleConfirm = () => {
    setApproved(true);
    onApprove(Array.from(excluded));
  };

  return (
    <div className="rounded-xl border border-violet-500/35 bg-violet-500/[0.06] overflow-hidden">
      {/* 标题栏 */}
      <div className="flex items-center justify-between gap-2 border-b border-violet-500/20 px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <ClipboardList className="size-4 shrink-0 text-violet-400" />
          <span className="text-xs font-semibold text-foreground truncate">
            {plan.appName || "正在规划产品方案…"}
          </span>
        </div>
        {isStreaming ? (
          <span className="inline-flex items-center gap-1 text-[10px] text-violet-300 shrink-0">
            <Loader2 className="size-3 animate-spin" />
            规划中
          </span>
        ) : (
          <Badge className="bg-violet-500/20 text-violet-200 border-0 text-[10px]">
            产品计划
          </Badge>
        )}
      </div>

      <div className="p-3.5 space-y-3 text-xs">
        {plan.summary && (
          <p className="text-neutral-300 leading-relaxed">{plan.summary}</p>
        )}

        {/* 功能清单（可勾选） */}
        {features.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
              <span>功能清单</span>
              {canApprove && !approved && !isStreaming && (
                <span className="text-[10px]">点击可取消勾选不需要的功能</span>
              )}
            </div>
            <div className="space-y-1.5">
              {features.map((feat, idx) => {
                if (!feat || !feat.name) return null;
                const isOff = excluded.has(feat.name);
                return (
                  <button
                    key={`${feat.name}-${idx}`}
                    type="button"
                    disabled={!canApprove || approved || isStreaming}
                    onClick={() => toggleFeature(feat.name)}
                    className={`flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      isOff
                        ? "border-border/50 bg-background/30 opacity-50 line-through"
                        : "border-border/80 bg-background/70 hover:border-violet-500/40"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border ${
                        isOff
                          ? "border-muted-foreground/40 bg-transparent"
                          : "border-violet-400 bg-violet-500/30 text-violet-200"
                      }`}
                    >
                      {!isOff && <Check className="size-2.5" />}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-foreground">
                          {feat.name}
                        </span>
                        {feat.priority && (
                          <span
                            className={`rounded px-1 py-0 text-[9px] font-mono ${
                              feat.priority === "P0"
                                ? "bg-indigo-500/20 text-indigo-300"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {feat.priority}
                          </span>
                        )}
                      </div>
                      {feat.description && (
                        <p className="text-[11px] text-muted-foreground leading-snug">
                          {feat.description}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 页面与视觉方向 */}
        {pages.length > 0 && (
          <div className="space-y-1">
            <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
              <Layout className="size-3" />
              视图结构
            </div>
            <div className="flex flex-wrap gap-1.5">
              {pages.map((p, i) => (
                <span
                  key={`${p}-${i}`}
                  className="rounded-md border border-border bg-background/60 px-2 py-0.5 text-[11px] text-neutral-300"
                >
                  {p}
                </span>
              ))}
            </div>
          </div>
        )}

        {plan.designStyle && (
          <div className="space-y-1">
            <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
              <Palette className="size-3" />
              设计方向
            </div>
            <p className="rounded-lg border border-border/70 bg-background/50 px-2.5 py-2 text-[11px] text-neutral-300 leading-relaxed">
              {plan.designStyle}
            </p>
          </div>
        )}

        {/* 文件规划 */}
        {files.length > 0 && (
          <div className="space-y-1">
            <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
              <FileCode2 className="size-3" />
              文件规划
            </div>
            <div className="rounded-lg border border-border/70 bg-background/50 p-2 space-y-1">
              {files.map((f, i) =>
                f?.path ? (
                  <div
                    key={`${f.path}-${i}`}
                    className="flex items-baseline gap-2 text-[11px]"
                  >
                    <code className="font-mono text-indigo-300 shrink-0">
                      {f.path}
                    </code>
                    <span className="text-muted-foreground truncate">
                      {f.purpose}
                    </span>
                  </div>
                ) : null
              )}
            </div>
          </div>
        )}

        {/* 底部操作按钮 */}
        {!isStreaming && canApprove && !approved && (
          <div className="flex items-center gap-2 pt-2 border-t border-violet-500/20">
            <Button
              size="sm"
              onClick={handleConfirm}
              className="flex-1 bg-indigo-600 text-white hover:bg-indigo-500 text-xs"
            >
              <Play className="size-3.5 fill-current" />
              确认并交由 Alex 构建
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={onRequestRevision}
              className="text-xs"
            >
              <MessageSquarePlus className="size-3.5" />
              补充修改
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
