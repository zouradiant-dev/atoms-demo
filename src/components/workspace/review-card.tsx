"use client";

import { useState } from "react";
import {
  Check,
  CheckCircle2,
  FileCode2,
  Loader2,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import type { CodeReviewReport, ReviewIssue } from "@/server/agents/prompts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface ReviewCardProps {
  report: Partial<CodeReviewReport>;
  isStreaming: boolean;
  canFix: boolean;
  onOpenFile: (path: string) => void;
  onFixIssues: (issues: ReviewIssue[]) => void;
}

function getScoreStyle(score: number): string {
  if (score >= 85) return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
  if (score >= 70) return "bg-amber-500/20 text-amber-300 border-amber-500/40";
  return "bg-destructive/20 text-destructive border-destructive/40";
}

function getSeverityBadge(severity?: string): string {
  if (severity === "P0") return "bg-destructive/20 text-destructive";
  if (severity === "P1") return "bg-amber-500/20 text-amber-300";
  return "bg-sky-500/20 text-sky-300";
}

export function ReviewCard({
  report,
  isStreaming,
  canFix,
  onOpenFile,
  onFixIssues,
}: ReviewCardProps) {
  const [unselected, setUnselected] = useState<Set<number>>(new Set());
  const [submitted, setSubmitted] = useState(false);

  const issues = Array.isArray(report.issues) ? report.issues : [];
  const strengths = Array.isArray(report.strengths) ? report.strengths : [];

  const toggleIssue = (idx: number) => {
    if (!canFix || submitted || isStreaming) return;
    setUnselected((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  };

  const selectedIssues = issues.filter(
    (issue, idx): issue is ReviewIssue =>
      Boolean(issue && issue.title) && !unselected.has(idx)
  );

  const handleApplyFixes = () => {
    if (selectedIssues.length === 0) return;
    setSubmitted(true);
    onFixIssues(selectedIssues);
  };

  return (
    <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.06] overflow-hidden">
      {/* 标题与评分栏 */}
      <div className="flex items-center justify-between gap-2 border-b border-amber-500/20 px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldAlert className="size-4 shrink-0 text-amber-400" />
          <span className="text-xs font-semibold text-foreground truncate">
            Bob 代码审查报告
          </span>
        </div>
        {isStreaming ? (
          <span className="inline-flex items-center gap-1 text-[10px] text-amber-300 shrink-0">
            <Loader2 className="size-3 animate-spin" />
            审查中
          </span>
        ) : typeof report.score === "number" ? (
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${getScoreStyle(
              report.score
            )}`}
          >
            {report.score} / 100
          </span>
        ) : null}
      </div>

      <div className="p-3.5 space-y-3 text-xs">
        {report.verdict && (
          <p className="text-neutral-200 font-medium leading-relaxed">
            {report.verdict}
          </p>
        )}

        {/* 亮点 */}
        {strengths.length > 0 && (
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-muted-foreground">
              做得好的地方
            </div>
            <div className="space-y-1">
              {strengths.map((s, i) =>
                s ? (
                  <div
                    key={`${s}-${i}`}
                    className="flex items-start gap-1.5 text-[11px] text-emerald-300/90"
                  >
                    <CheckCircle2 className="size-3.5 shrink-0 mt-0.5 text-emerald-400" />
                    <span>{s}</span>
                  </div>
                ) : null
              )}
            </div>
          </div>
        )}

        {/* 问题与建议清单 */}
        {issues.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
              <span>建议修复项（{issues.length}）</span>
              {canFix && !submitted && !isStreaming && (
                <span className="text-[10px]">可勾选需要 Alex 修复的项</span>
              )}
            </div>
            <div className="space-y-1.5">
              {issues.map((issue, idx) => {
                if (!issue || !issue.title) return null;
                const isOff = unselected.has(idx);
                return (
                  <div
                    key={`${issue.title}-${idx}`}
                    className={`rounded-lg border px-2.5 py-2 transition-colors ${
                      isOff
                        ? "border-border/50 bg-background/30 opacity-50"
                        : "border-border/80 bg-background/70"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        disabled={!canFix || submitted || isStreaming}
                        onClick={() => toggleIssue(idx)}
                        className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border ${
                          isOff
                            ? "border-muted-foreground/40 bg-transparent"
                            : "border-amber-400 bg-amber-500/30 text-amber-200"
                        }`}
                        aria-label="选择修复项"
                      >
                        {!isOff && <Check className="size-2.5" />}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {issue.severity && (
                            <Badge
                              className={`h-4 px-1 text-[9px] font-mono border-0 ${getSeverityBadge(
                                issue.severity
                              )}`}
                            >
                              {issue.severity}
                            </Badge>
                          )}
                          <span className="font-medium text-foreground">
                            {issue.title}
                          </span>
                          {issue.file && (
                            <button
                              type="button"
                              onClick={() => onOpenFile(issue.file)}
                              className="inline-flex items-center gap-1 rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300 hover:bg-white/10"
                              title="在代码视图中打开"
                            >
                              <FileCode2 className="size-2.5" />
                              {issue.file}
                            </button>
                          )}
                        </div>
                        {issue.suggestion && (
                          <p className="text-[11px] text-muted-foreground leading-snug">
                            {issue.suggestion}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 一键交由 Alex 修复 */}
        {!isStreaming && canFix && !submitted && issues.length > 0 && (
          <div className="pt-2 border-t border-amber-500/20">
            <Button
              size="sm"
              disabled={selectedIssues.length === 0}
              onClick={handleApplyFixes}
              className="w-full bg-indigo-600 text-white hover:bg-indigo-500 text-xs"
            >
              <Wrench className="size-3.5" />
              交由 Alex 修复已选的 {selectedIssues.length} 项问题
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
