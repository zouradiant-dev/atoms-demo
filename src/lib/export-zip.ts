import JSZip from "jszip";
import type { ProjectFiles } from "@/lib/starter-files";

function sanitizeFilename(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned.slice(0, 40) || "atoms-app";
}

/**
 * 将 Sandpack 虚拟文件集合打包为一个开箱即用的标准 Vite + React + TypeScript + Tailwind 工程 ZIP。
 * 解压后执行 `npm install && npm run dev` 即可在本地独立运行。
 */
export async function exportProjectAsZip(
  projectTitle: string,
  files: ProjectFiles
): Promise<void> {
  const zip = new JSZip();
  const safeName = sanitizeFilename(projectTitle);

  // package.json
  const packageJson = {
    name: safeName.toLowerCase(),
    private: true,
    version: "0.1.0",
    type: "module",
    scripts: {
      dev: "vite",
      build: "tsc -b && vite build",
      preview: "vite preview",
    },
    dependencies: {
      react: "^19.0.0",
      "react-dom": "^19.0.0",
      "lucide-react": "^0.475.0",
      clsx: "^2.1.1",
      "date-fns": "^4.1.0",
    },
    devDependencies: {
      "@types/react": "^19.0.0",
      "@types/react-dom": "^19.0.0",
      "@vitejs/plugin-react": "^4.3.4",
      typescript: "^5.7.2",
      vite: "^6.1.0",
    },
  };

  zip.file("package.json", JSON.stringify(packageJson, null, 2));

  zip.file(
    "vite.config.ts",
    `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
});
`
  );

  zip.file(
    "tsconfig.json",
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2020",
          useDefineForClassFields: true,
          lib: ["ES2020", "DOM", "DOM.Iterable"],
          module: "ESNext",
          skipLibCheck: true,
          moduleResolution: "bundler",
          allowImportingTsExtensions: true,
          isolatedModules: true,
          moduleDetection: "force",
          noEmit: true,
          jsx: "react-jsx",
          strict: true,
        },
        include: ["src"],
      },
      null,
      2
    )
  );

  zip.file(
    "index.html",
    `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${projectTitle.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</title>
    <script src="https://cdn.tailwindcss.com"></script>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/index.tsx"></script>
  </body>
</html>
`
  );

  zip.file(
    "README.md",
    `# ${projectTitle}

本项目由 **Atoms Demo** AI 智能体自动生成并导出。

## 本地运行
\`\`\`bash
npm install
npm run dev
\`\`\`
`
  );

  // 将 Sandpack 根目录下的源码文件放入 src/
  for (const [rawPath, content] of Object.entries(files)) {
    const relative = rawPath.replace(/^\/+/, "");
    if (!relative) continue;
    zip.file(`src/${relative}`, content);
  }

  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeName}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
