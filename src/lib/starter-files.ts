export type ProjectFiles = Record<string, string>;

export const STARTER_FILES: ProjectFiles = {
  "/index.tsx": `import React, { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App";

const root = createRoot(document.getElementById("root")!);
root.render(
  <StrictMode>
    <App />
  </StrictMode>
);
`,
  "/styles.css": `* {
  box-sizing: border-box;
}

html,
body,
#root {
  height: 100%;
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
`,
  "/App.tsx": `export default function App() {
  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex items-center justify-center p-6">
      <div className="max-w-md text-center space-y-3">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 text-2xl">
          ✨
        </div>
        <h1 className="text-xl font-semibold tracking-tight">
          描述你的应用，Alex 会帮你构建
        </h1>
        <p className="text-sm text-neutral-400 leading-relaxed">
          在左侧对话框输入需求，智能体会自动规划结构、编写代码并在右侧实时渲染预览。
        </p>
      </div>
    </div>
  );
}
`,
};
