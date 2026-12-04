import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center text-foreground">
      <div className="max-w-md space-y-4">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
          <Sparkles className="size-6" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">页面不存在</h1>
        <p className="text-sm text-muted-foreground">
          你访问的项目可能尚未发布、已被删除，或属于其他访客会话。
        </p>
        <div className="pt-2">
          <Link href="/">
            <Button className="bg-indigo-600 text-white hover:bg-indigo-500">
              返回 Atoms Demo 首页
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
