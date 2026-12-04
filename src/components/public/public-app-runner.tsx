"use client";

import Link from "next/link";
import { SandpackProvider, SandpackPreview } from "@codesandbox/sandpack-react";
import { Sparkles } from "lucide-react";
import type { ProjectFiles } from "@/lib/starter-files";

interface PublicAppRunnerProps {
  title: string;
  files: ProjectFiles;
}

export function PublicAppRunner({ title, files }: PublicAppRunnerProps) {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-neutral-950">
      <SandpackProvider
        template="react-ts"
        theme="dark"
        files={files}
        options={{
          externalResources: ["https://cdn.tailwindcss.com"],
          autorun: true,
        }}
        customSetup={{
          dependencies: {
            "lucide-react": "latest",
            clsx: "latest",
            "date-fns": "latest",
          },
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

      {/* 右下角品牌徽标 */}
      <Link
        href="/"
        title={`「${title}」由 Atoms Demo 构建，点击免费体验`}
        className="fixed bottom-3 right-3 z-[9999] inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-neutral-900/90 backdrop-blur px-3 py-1.5 text-[11px] font-medium text-neutral-200 shadow-lg hover:border-indigo-400/50 hover:text-white transition-colors"
      >
        <Sparkles className="size-3 text-indigo-400" />
        Built with Atoms Demo
      </Link>
    </div>
  );
}
