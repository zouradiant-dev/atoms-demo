"use client";

import { Clock, Eye, History, Loader2, RotateCcw } from "lucide-react";
import type { Version } from "@/server/db/schema";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface VersionHistorySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  versions: Version[];
  currentVersionId: string | null;
  previewingVersionId: string | null;
  restoringId: string | null;
  onPreview: (version: Version) => void;
  onRestore: (version: Version) => void;
}

function formatTime(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  return date.toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function VersionHistorySheet({
  open,
  onOpenChange,
  versions,
  currentVersionId,
  previewingVersionId,
  restoringId,
  onPreview,
  onRestore,
}: VersionHistorySheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md flex flex-col p-0">
        <SheetHeader className="border-b border-border px-5 py-4">
          <SheetTitle className="flex items-center gap-2 text-sm">
            <History className="size-4 text-indigo-400" />
            历史记录
          </SheetTitle>
          <SheetDescription className="text-xs">
            每轮构建自动保存版本快照，可随时预览或一键恢复。
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5">
          {versions.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              暂无版本记录
            </div>
          ) : (
            versions.map((ver) => {
              const isCurrent = ver.id === currentVersionId;
              const isPreviewing = ver.id === previewingVersionId;
              const isRestoring = restoringId === ver.id;
              const fileCount = Object.keys(ver.files ?? {}).length;

              return (
                <div
                  key={ver.id}
                  className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                    isPreviewing
                      ? "border-amber-500/50 bg-amber-500/10"
                      : isCurrent
                      ? "border-indigo-500/40 bg-indigo-500/[0.08]"
                      : "border-border bg-card/50 hover:bg-card"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge
                          variant="secondary"
                          className="font-mono text-[10px] px-1.5 py-0"
                        >
                          v{ver.number}
                        </Badge>
                        {isCurrent && (
                          <Badge className="bg-indigo-500/20 text-indigo-300 border-0 text-[10px] px-1.5 py-0">
                            当前
                          </Badge>
                        )}
                        {isPreviewing && (
                          <Badge className="bg-amber-500/20 text-amber-300 border-0 text-[10px] px-1.5 py-0">
                            预览中
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs font-medium text-foreground truncate">
                        {ver.title}
                      </p>
                    </div>
                    <span className="text-[10px] text-muted-foreground shrink-0">
                      {fileCount} 个文件
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Clock className="size-3" />
                      {formatTime(ver.createdAt)}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {!isPreviewing && (
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => onPreview(ver)}
                          className="text-[11px]"
                        >
                          <Eye className="size-3" />
                          预览
                        </Button>
                      )}
                      {!isCurrent && (
                        <Button
                          variant="secondary"
                          size="xs"
                          disabled={Boolean(restoringId)}
                          onClick={() => onRestore(ver)}
                          className="text-[11px]"
                        >
                          {isRestoring ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <RotateCcw className="size-3" />
                          )}
                          恢复
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
