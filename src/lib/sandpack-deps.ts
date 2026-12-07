import type { ProjectFiles } from "@/lib/starter-files";

const PINNED_VERSIONS: Record<string, string> = {
  "lucide-react": "0.469.0",
  clsx: "2.1.1",
  "date-fns": "4.1.0",
};

/**
 * 仅按代码实际 import 的依赖按需传给 Sandpack，并锁定精确版本号以命中 CodeSandbox CDN 强缓存，
 * 避免使用 "latest" 触发慢打包或下载未用到的重型依赖（如 date-fns）。
 */
export function getSandpackDependencies(
  files: ProjectFiles
): Record<string, string> {
  const allCode = Object.values(files).join("\n");
  const deps: Record<string, string> = {};

  for (const [pkg, version] of Object.entries(PINNED_VERSIONS)) {
    if (allCode.includes(pkg)) {
      deps[pkg] = version;
    }
  }

  return deps;
}
