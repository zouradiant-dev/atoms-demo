# Atoms Demo

一个受 [atoms.dev](https://atoms.dev/) 启发的 AI 智能体应用构建平台：用自然语言描述想法，由多智能体（Alex 工程师 / Emma 产品经理）流式生成可运行的 React 应用，并在浏览器中实时预览、多轮迭代、版本回滚与分享。

## 技术栈
- **框架**：Next.js 15（App Router）+ TypeScript + Tailwind CSS v4 + shadcn/ui
- **AI**：Vercel AI SDK（`ai` / `@ai-sdk/react` / `@ai-sdk/openai-compatible`）
- **预览**：Sandpack（`@codesandbox/sandpack-react`，浏览器端多文件 React 沙箱）
- **数据层**：Postgres（Neon / Supabase）+ Drizzle ORM
- **身份**：匿名 `visitor_id` httpOnly cookie（无需注册）
- **部署**：Vercel

## 本地运行
1. 安装依赖：
   ```bash
   pnpm install
   ```
2. 复制环境变量模板并填写：
   ```bash
   cp .env.example .env.local
   ```
3. 推送数据库表结构：
   ```bash
   pnpm db:push
   ```
4. 启动开发服务器：
   ```bash
   pnpm dev
   ```

## 开发进度
- [x] P1：脚手架 + shadcn/ui + 控制台首页
- [x] P2：Postgres + Drizzle Schema + 匿名身份 + 项目管理
- [ ] P3：工作台布局 + Sandpack 预览与代码视图
- [ ] P4：Agent 核心（流式写文件 + 时间线 + 跟随智能体）
- [ ] P5：版本快照 + 历史抽屉 + 一键恢复
- [ ] P6：计划模式（Emma 规划 + 人工确认 + Alex 执行）
- [ ] P7：运行时报错一键修复 + 后续建议 + 消息排队
- [ ] P8：公开分享链接 `/p/[slug]` + 限流 + 打磨
