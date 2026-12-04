"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { publishProject, unpublishProject } from "@/server/actions/publish";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface PublishDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  publishedSlug: string | null;
  publishedVersionId: string | null;
  currentVersionId: string | null;
  currentVersionNumber: number;
  onUpdated: (slug: string | null, publishedVersionId: string | null) => void;
}

export function PublishDialog({
  open,
  onOpenChange,
  projectId,
  publishedSlug,
  publishedVersionId,
  currentVersionId,
  currentVersionNumber,
  onUpdated,
}: PublishDialogProps) {
  const [busy, setBusy] = useState<"publish" | "unpublish" | null>(null);
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "";
  const publicUrl = publishedSlug ? `${origin}/p/${publishedSlug}` : "";
  const hasUnpublishedChanges =
    Boolean(publishedSlug) &&
    Boolean(currentVersionId) &&
    publishedVersionId !== currentVersionId;

  const handlePublish = async () => {
    setBusy("publish");
    const res = await publishProject(projectId);
    setBusy(null);
    if ("error" in res) {
      toast.error(res.error);
      return;
    }
    onUpdated(res.slug, res.publishedVersionId);
    toast.success(publishedSlug ? "已将最新版本更新至公开链接" : "应用已发布上线");
  };

  const handleUnpublish = async () => {
    setBusy("unpublish");
    const res = await unpublishProject(projectId);
    setBusy(null);
    if ("error" in res) {
      toast.error(res.error);
      return;
    }
    onUpdated(null, null);
    toast.success("已取消发布，公开链接已失效");
  };

  const handleCopy = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      toast.success("已复制公开链接");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("复制失败");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Globe className="size-4 text-indigo-400" />
            发布与分享应用
          </DialogTitle>
          <DialogDescription className="text-xs">
            发布后将生成一个免登录可访问的公开链接，任何人都可以直接打开体验。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-1">
          <div className="flex items-center justify-between rounded-xl border border-border bg-card/60 px-3.5 py-2.5 text-xs">
            <span className="text-muted-foreground">发布状态</span>
            {publishedSlug ? (
              <div className="flex items-center gap-1.5">
                <Badge className="bg-emerald-500/20 text-emerald-300 border-0 text-[10px]">
                  已发布
                </Badge>
                {hasUnpublishedChanges && (
                  <Badge className="bg-amber-500/20 text-amber-300 border-0 text-[10px]">
                    有未发布更新（v{currentVersionNumber}）
                  </Badge>
                )}
              </div>
            ) : (
              <Badge variant="secondary" className="text-[10px]">
                未发布
              </Badge>
            )}
          </div>

          {publishedSlug && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                公开访问链接
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  readOnly
                  value={publicUrl}
                  className="h-9 flex-1 rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground outline-none"
                />
                <Button variant="outline" size="icon" onClick={handleCopy} title="复制链接">
                  {copied ? (
                    <Check className="size-4 text-emerald-400" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                </Button>
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-border hover:bg-muted transition-colors"
                  title="在新标签页打开"
                >
                  <ExternalLink className="size-4" />
                </a>
              </div>
            </div>
          )}

          <p className="text-[11px] text-muted-foreground leading-relaxed">
            发布的是当前版本（v{currentVersionNumber}）。后续你继续修改代码时，线上公开页会保持稳定，需要再次点击“更新发布”才会同步。
          </p>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
            {publishedSlug ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={Boolean(busy)}
                onClick={handleUnpublish}
                className="text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
              >
                {busy === "unpublish" && <Loader2 className="size-3.5 animate-spin" />}
                取消发布
              </Button>
            ) : (
              <span />
            )}

            <Button
              size="sm"
              disabled={Boolean(busy)}
              onClick={handlePublish}
              className="bg-indigo-600 text-white hover:bg-indigo-500 text-xs"
            >
              {busy === "publish" ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <UploadCloud className="size-3.5" />
              )}
              {publishedSlug ? "更新到最新版本" : "立即发布"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
