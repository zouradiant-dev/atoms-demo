"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { SandpackProvider, SandpackPreview } from "@codesandbox/sandpack-react";
import { RefreshCw, Sparkles } from "lucide-react";
import type { ProjectFiles } from "@/lib/starter-files";
import { getSandpackDependencies } from "@/lib/sandpack-deps";

interface PublicAppRunnerProps {
  title: string;
  files: ProjectFiles;
}

export function PublicAppRunner({ title, files }: PublicAppRunnerProps) {
  const [reloadKey, setReloadKey] = useState(0);
  const deps = useMemo(() => getSandpackDependencies(files), [files]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-neutral-950">
      <SandpackProvider
        key={reloadKey}
        template="react-ts"
        theme="dark"
        files={files}
        options={{
          externalResources: ["https://cdn.tailwindcss.com"],
          autorun: true,
        }}
        customSetup={{
          dependencies: deps,
        }}
        className="!h-full !w-full"
      >
        <SandpackPreview
          showOpenInCodeSandbox={false}
          showRefreshButton={false}
          showNavigator={false}
          className="!h-full !w-full"
        />
      </SandpackProvider>

      {/* 右下角品牌徽标与重新加载按钮 */}
      <div className="fixed bottom-3 right-3 z-[9999] flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          title="重新加载应用"
          className="inline-flex size-7 items-center justify-center rounded-full border border-white/15 bg-neutral-900/90 backdrop-blur text-neutral-300 shadow-lg hover:border-indigo-400/50 hover:text-white transition-colors"
        >
          <RefreshCw className="size-3.5" />
        </button>
        <Link
          href="/"
          title={`「${title}」由 Atoms Demo 构建，点击免费体验`}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-neutral-900/90 backdrop-blur px-3 py-1.5 text-[11px] font-medium text-neutral-200 shadow-lg hover:border-indigo-400/50 hover:text-white transition-colors"
        >
          <Sparkles className="size-3 text-indigo-400" />
          Built with Atoms Demo
        </Link>
      </div>
    </div>
  );
}
