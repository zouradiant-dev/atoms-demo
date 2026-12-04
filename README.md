# Atoms Demo — AI 智能体应用构建平台

> 一个受 [atoms.dev](https://atoms.dev/) 启发的 AI Native 全栈原型：用自然语言描述想法，由多智能体团队（**Emma 产品经理** / **Alex 工程师** / **Bob 架构与 QA**）流式规划、编写、审查多文件 React 应用，并在浏览器中实时预览、多轮迭代、版本回滚与一键公开分享。

- **在线体验链接**：https://atoms-demo-beta.vercel.app （无需注册，打开即用）
- **GitHub 仓库**：https://github.com/zouradiant-dev/atoms-demo
- **已发布的精选生成案例（免登录直接体验）**：
  - 暖米纸张待办清单：https://atoms-demo-beta.vercel.app/p/58uems4s
  - 深色质感番茄钟：https://atoms-demo-beta.vercel.app/p/uxxw2vq8
  - 轻量日常记账本：https://atoms-demo-beta.vercel.app/p/kuc9rw3c

---

## 1. 功能清单（对照 Atoms 核心体验）

### ✅ 已完成
- **免注册即用**：基于 `httpOnly` Cookie 自动签发匿名 `visitor_id`，不同访客项目严格隔离。
- **控制台与项目管理**：
  - 类 Atoms 深色控制台首页（大圆角输入框、`+` 上传 `.md/.txt/.json/.csv` 参考文档与预设视觉风格、构建/计划切换、4 个示例提示词卡片）
  - 独立项目管理页 `/projects`（支持关键词搜索、按模式筛选、新建与删除）
- **三智能体协作闭环（核心延展能力）**：
  - **计划模式（Emma · 产品经理）**：先输出结构化产品计划卡片（功能清单 P0/P1、视图结构、设计方向、文件规划），用户可勾选/剔除功能项或提出修改，确认后自动交由 Alex 按计划构建
  - **构建模式（Alex · 工程师）**：拆解需求、流式编写多文件 React + TypeScript + Tailwind 工程
  - **审查模式（Bob · 架构与 QA）**：顶部点击 **「Bob 审查」** 或切换审查模式，读取当前项目全部源码输出结构化审查报告（0–100 综合评分、亮点、分严重度 P0/P1/P2 问题与文件定位），勾选问题可 **一键交由 Alex 按审查意见修复**
- **过程可见的工作台体验**：
  - 左侧可折叠「工作流程」竖向时间线 + 胶囊状文件写入卡片（连续多个文件自动折叠为「显示 N 个更多」）
  - 右侧「正在跟随智能体」自动切换：写代码时自动切到代码视图逐字流式展示，写完自动切回 Sandpack 实时预览
  - 支持生成中消息排队（按 Enter 排队，本轮结束后自动发送）、桌面/移动端预览宽度切换、首轮自动命名项目、3 条后续改进建议气泡
- **运行时错误检测与自动修复闭环（Auto-Fix Loop）**：
  - Sandpack 预览捕获编译/运行时错误后，右下角浮出错误卡片，点击 **「让 Alex 修复」** 一键回传报错
  - 预览工具栏提供 **「自动修复」** 开关，开启后生成结束如捕获到报错自动回传 Alex 修复一次（每轮最多 1 次防止死循环）
- **悬浮设计主题快捷换肤**：
  - 预览底部悬浮 **「设计主题」** 工具条，内置 5 套精选设计语言（暗黑极简 / 暖米纸张 / 翡翠清透 / 赛博霓虹 / 海洋极光），一键让 Alex 保留全部功能并整体重绘视觉风格
- **完整版本快照与回滚**：
  - 每轮文件改动自动生成不可变版本快照（`v1`, `v2`…），聊天内附版本卡片
  - 右侧「历史记录」抽屉支持随时 **预览历史版本**（带顶部提示横幅）与 **一键恢复**（创建新版本并热切换）
- **一键发布与发现广场**：
  - 生成 8 位免登录公开链接 `/p/[slug]`，独立绑定已发布版本快照（后续修改不影响线上版本，需手动点「更新到最新版本」），支持取消发布
  - 首页内置 **「发现」广场 Tab**，展示所有已公开发布的应用，新访客/评审无需等待生成即可一键体验
- **一键导出可运行 Vite 工程 ZIP**：
  - 代码视图文件树底部点击 **「导出项目」**，自动补充 `package.json`、`vite.config.ts`、`tsconfig.json`、`index.html`，打包下载后 `npm install && npm run dev` 即可在本地独立运行
- **数据持久化与安全防护**：
  - 全量持久化到 Neon Postgres（`projects` / `messages` / `versions` / `usage_limits`）
  - 所有项目/版本/消息读写严格校验归属（含数据库层 `setWhere` 防越权更新）、并发增量合并、基于 Postgres 原子计数的多维度限流（单访客每分钟/每天 + 单 IP 每天）及单条消息长度上限
- **响应式与容错**：窄屏/移动端工作台支持 `[对话] [预览/代码]` 切换，内置全局错误边界与 404 页面

### 🚧 未完成（受限于 6–8h 范围主动取舍）
- 可视化点选预览元素定向修改（Visual Edit）
- 多模型并行生成的竞赛模式（Race Mode）
- 云端容器沙箱（支持任意 npm 包安装与真实后端托管）
- GitHub 仓库双向同步

---

## 2. 系统架构

```mermaid
flowchart LR
  subgraph Client["浏览器端 (Next.js App Router)"]
    UI["工作台 UI (useChat + Zustand)"]
    SP["Sandpack 浏览器沙箱 (React + TS + Tailwind)"]
    UI <--> SP
  end

  subgraph Server["服务端 (Vercel Serverless)"]
    MW["Middleware (匿名 visitor_id Cookie)"]
    API["POST /api/chat (Vercel AI SDK streamText)"]
    SA["Server Actions (项目 / 版本 / 发布)"]
    RL["Rate Limiter (Postgres 原子计数)"]
  end

  subgraph External["外部依赖"]
    LLM["OpenAI 兼容 LLM (DeepSeek / Claude / GPT)"]
    DB[("Neon Postgres (HTTP Serverless)")]
  end

  MW --> UI
  UI -->|"流式对话 + 工具参数"| API
  UI --> SA
  API --> RL --> DB
  API -->|"write_file / delete_file / finish / submit_plan / submit_review"| LLM
  API --> DB
  SA --> DB
```

---

## 3. 关键设计与工程取舍

| 设计点 | 选型方案 | 为什么这么取舍 | 代价与应对 |
|---|---|---|---|
| **应用运行环境** | Sandpack（浏览器端 React+TS 沙箱） | 零云端容器基础设施成本、Vercel 直接部署、预览秒级启动 | 不能安装任意 npm 包、无后端；通过 System Prompt 明确约束白名单依赖（`lucide-react` / `clsx` / `date-fns`）并用 `localStorage` 实现本地持久化 |
| **代码写入协议** | 工具调用整文件写入 `write_file(path, content)` | 相比行号 diff/patch 鲁棒性高得多，且可借助 AI SDK 流式工具参数实现右侧代码逐字打字效果 | 迭代时 token 消耗略高；Prompt 要求迭代只改必要文件 |
| **多智能体编排** | 构建（Alex）/ 计划（Emma → Alex）/ 审查（Bob → Alex）三角色闭环 | 实测 Atoms 后发现轻量需求不需要每次走完整审批流；三角色分工兼顾“明确需求快出结果”“复杂需求先对齐范围”和“构建后 QA 审查修复” | 相比 Atoms 8 角色，聚焦研发核心链路（PM / 工程师 / 架构 QA），避免多轮空转拉长等待时间 |
| **版本存储模型** | 每轮变更存完整 `files` JSONB 快照 | 恢复与历史预览均为 `O(1)`，且并发修改时旧快照永不丢失 | 相比 git 对象略有存储冗余，对于轻量前端工程可忽略 |
| **数据库连接** | `@neondatabase/serverless`（HTTP 443） | 避免 Serverless 冷启动连接池耗尽与本地 5432 端口网络受限 | 事务改用 `db.batch()` 保证原子性 |
| **用户身份** | 匿名 `visitor_id` httpOnly Cookie | 满足“无需注册”要求，同时实现多访客项目与限流隔离 | 清除浏览器 Cookie 会开启新会话；已发布链接 `/p/[slug]` 不受会话限制 |

---

## 4. 本地运行与部署

### 环境要求
- Node.js 20+
- pnpm 10+
- 一个 Postgres 数据库（推荐 [Neon](https://neon.tech/) 免费版）
- 一个支持工具调用与流式输出的 OpenAI 兼容 LLM API Key（如 DeepSeek、OpenRouter、OpenAI）

### 启动步骤
```bash
# 1. 安装依赖
pnpm install

# 2. 复制环境变量模板并填入真实配置
cp .env.example .env

# 3. 初始化数据库表结构（projects / messages / versions / usage_limits）
pnpm db:init

# 4. 启动本地开发服务器
pnpm dev
```

### 环境变量（见 `.env.example`）
| 变量名 | 说明 | 示例 |
|---|---|---|
| `DATABASE_URL` | Neon / Postgres 连接字符串 | `postgresql://user:pass@host/db?sslmode=require` |
| `LLM_API_KEY` | LLM 接口密钥 | `sk-...` |
| `LLM_BASE_URL` | OpenAI 兼容 Base URL | `https://api.deepseek.com/v1` |
| `LLM_MODEL` | 模型名称 | `deepseek-chat` |

### Vercel 部署
1. 在 Vercel 导入 GitHub 仓库。
2. 在 **Settings → Environment Variables** 中填入上述 4 个环境变量。
3. 触发部署即可（无需额外构建配置）。

---

## 5. 如果继续投入时间（后续扩展优先级）

1. **P0 — 可视化元素选中编辑（Visual Edit）**：向预览沙箱注入元素选择脚本与源码定位插件，允许用户点选页面上的按钮/文案后直接局部修改。
2. **P0 — 自动视觉自检闭环**：对标 Atoms 的 Playwright 检查机制，构建完成后自动校验渲染异常、白屏或控制台报错并自动触发修复循环。
3. **P1 — 竞赛模式（Race Mode）**：同时向 2–3 个模型发起并行生成，提供分屏预览对比，用户择优保留。
4. **P1 — GitHub 仓库双向同步与自定义域名**：一键将项目推送到用户 GitHub 仓库并支持自定义域名绑定。
5. **P2 — 升级运行时为 WebContainer / 云端沙箱 + 托管后端**：支持任意 npm 依赖、真实 API 路由与托管数据库，迈向完整全栈应用构建。
