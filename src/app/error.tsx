"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center text-foreground">
      <div className="max-w-md space-y-4 rounded-2xl border border-border bg-card/70 p-8">
        <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-destructive/15 text-destructive">
          <AlertTriangle className="size-5" />
        </div>
        <h2 className="text-lg font-semibold">页面出现了一点问题</h2>
        <p className="text-xs text-muted-foreground leading-relaxed break-words">
          {error.message || "发生未知错误，请稍后重试。"}
        </p>
        <div className="flex items-center justify-center gap-2 pt-2">
          <Button size="sm" onClick={reset}>
            <RotateCcw className="size-3.5" />
            重试
          </Button>
          <Link href="/">
            <Button size="sm" variant="outline">
              返回首页
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
