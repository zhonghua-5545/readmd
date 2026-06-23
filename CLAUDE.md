# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

readmd 是一个基于 Tauri v2 的轻量桌面 Markdown WYSIWYG 编辑器，体验类似 Typora 但更轻量。

## 构建与开发命令

```bash
npm install          # 首次使用：安装依赖
npm run dev          # 启动 Vite 开发服务器（端口 1420）
npm run build        # TypeScript 编译 + Vite 生产构建
npm run tauri dev    # 启动 Tauri 开发模式（Vite + Rust 后端 + 系统 WebView2）
npm run tauri build  # 打包为可分发的桌面应用
```

* `npm run tauri` 等价于 `tauri` CLI，支持 `dev`、`build` 等子命令
* `npm run build` = `tsc && vite build`，TypeScript 严格模式 (`strict: true`)
* 构建产物：前端到 `dist/`，Tauri 读取 `src-tauri/tauri.conf.json` 中的 `frontendDist: "../dist"`

### 沙箱环境离线构建

当 Windows 安全软件阻断 libcurl 线程（`getaddrinfo() thread failed`）时，cargo 无法联网。唯一解是通过 WSL 执行 `cargo vendor` 生成离线依赖：

```
WSL 联网机器                         Windows 沙箱
cargo vendor vendor/  ──tar.gz──→   解压到 src-tauri/vendor/
                                    配置 .cargo/config.toml → vendor 源
                                    cargo build --offline
```

详见 `src-tauri/vendor_instructions.md`。当前 vendor 目录含 448 crates。

## 技术栈

| 层面   | 选型                                                            |
| ---- | ------------------------------------------------------------- |
| 桌面壳  | Tauri v2（Rust 后端 + 系统 WebView2）                               |
| 前端框架 | React 18 + TypeScript + Vite                                  |
| 样式   | Tailwind CSS 3（`darkMode: "class"`）                           |
| 编辑器  | Milkdown v7 (ProseMirror) + GFM + 数学公式 (KaTeX) + 代码高亮 (Prism) |
| 状态管理 | Zustand v4（单 store）                                           |
| 拖拽排序 | @dnd-kit v6 (core + sortable + utilities)                    |
| 安全净化 | DOMPurify v3（强制 overrides ^3.4.11 修复 CVE-2025-15599）      |

## 架构

```
┌─ Tauri WebView ─────────────────────────────────────┐
│  App.tsx (布局容器 + 主题同步到 <html>)              │
│  ├── TitleBar.tsx   自定义标题栏（Tauri decorations 禁用）│
│  ├── Sidebar.tsx    文件树（拖拽排序 + .md 文件列表）│
│  │   └── SortableFileItem  DnD 可排序行组件         │
│  ├── Editor.tsx     Milkdown WYSIWYG 编辑器          │
│  │   └── sanitizeMarkdown()  内容 XSS 净化层        │
│  └── Toolbar.tsx    浮动 PDF 导出按钮 (window.print) │
├─ Zustand Store (editorStore.ts) ────────────────────┤
│  文件状态: filePath, fileName, content, isDirty     │
│  UI 状态: theme, sidebarOpen, sourceMode            │
│  目录状态: workingDir, fileList, fileOrder          │
├─ fileIO.ts ─────────────────────────────────────────┤
│  invoke() 封装：读写/列表/删除/存在检查              │
│  排序持久化：readOrder() / saveOrder()              │
│  共享 helper：openFileInDir / saveFile / listFiles  │
└─────────────────────────────────────────────────────┘
         │ invoke() IPC
┌─ Rust Backend (src-tauri/src/lib.rs) ───────────────┐
│  安全层: validate_path → check_file_allowed         │
│    → canonicalize (解析 symlink) → 前缀白名单检查    │
│  Tauri commands: read_file, write_file,             │
│    list_md_files, delete_file, file_exists          │
│  + dirs crate (HOME/DESKTOP/DOCUMENT 解析)          │
└─────────────────────────────────────────────────────┘
```

关键设计决策：

* **Markdown 解析全在前端**：Milkdown/ProseMirror 处理所有 AST 和渲染，Rust 仅做文件 I/O 和安全校验
* **文件 I/O 通过 `invoke()` IPC**：前端 `utils/fileIO.ts` 封装 Tauri 命令调用，不直接访问文件系统
* **编辑器生命周期**：`Editor.make()` 在 `useEffect([], [])` 中创建一次；文件切换时通过 `replaceAll()` 替换内容
* **自动保存**：3 秒 debounce，监听 Milkdown 的 `markdownUpdated` 事件
* **主题**：Zustand `theme` 字段 → `<html class="dark">` 切换 Tailwind 暗色模式；Prism 深色主题通过 `<link>` + `disabled` 切换（组件卸载时才移除，避免重复 CDN 请求）
* **XSS 防御**：`sanitizeMarkdown()` 在内容进入 store 前剥离 `<script>` 标签、事件处理器、`javascript:` 协议（保护代码块内内容不受影响）
* **安全配置**：`withGlobalTauri: false`（关闭 `window.__TAURI__` 全局暴露）；CSP 禁止 `object-src` / `frame-ancestors`，限制 `base-uri` / `form-action` / `connect-src` 到 `'self'`

## 重要约定

* `src/hooks/useFileIO.ts` 已废弃——所有组件正迁移到 `src/utils/fileIO.ts` 直接导入。不要新增对 `useFileIO` 的引用
* 不能在非 React 上下文中使用 hooks，但 Zustand 的 `useEditorStore.getState()` 可在任何地方读取/写入 store
* **`saveFile()` 可安全重复调用**：内置 `isDirty` 和 `filePath` 守卫，无脏数据时静默返回
* **`openFileInDir(dir, name)` 是统一的文件打开入口**：读取内容 → 写入编辑器状态。新增文件打开逻辑应复用此 helper
* **`listFiles(dir)` 有副作用**：返回文件数组的同时会隐式更新 `store.fileList` 和 `store.fileOrder`（从 `.readmd_order.json` 加载用户排序）
* **异步错误处理用 `try/catch`**：`fileIO.ts` 中所有 `invoke()` 调用统一用 `try/catch` 包裹并抛带路径上下文的 `Error`，调用方自行决定如何报告（`alert()` 用于用户操作，`console.error()` 用于后台操作）
* **路径拼接**：使用 `joinPath(dir, name)` from `src/utils/fileIO.ts`，不要手动 `` `${dir}/${name}` ``。`joinPath` 会拒绝含 `..`、`/`、`\` 的文件名
* **拖拽排序**：文件列表显示源为 `fileOrder`（非 `fileList`）。排序持久化在 `.readmd_order.json` 中。拖拽手柄 `⠿` 独立触发拖拽，点击行其余部分打开文件
* Tauri 权限定义在 `src-tauri/capabilities/default.json`：仅含 `core:default` + 4 个窗口 API + `dialog:allow-open`，路径访问由 Rust 端 `check_file_allowed()` 统一校验（限制在 HOME/DESKTOP/DOCUMENT 内）
* `tauri.conf.json` 中 `app.windows[0].decorations: false`——应用使用自定义标题栏，`.drag-region` / `.no-drag` CSS 类控制窗口拖拽区域
* 打印/PDF 导出通过 `window.print()` + `@media print` CSS 规则实现，需隐藏标题栏、侧栏、按钮等 UI 元素；打印规则显式覆写了深色模式变体

### 安全约定

* `tauri.conf.json`：
  * `withGlobalTauri: false` — 关闭 `window.__TAURI__` 全局暴露，防止恶意 Markdown 内脚本调用 Tauri API
  * CSP: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; connect-src 'self'`
* Rust 端文件操作执行三层校验：`validate_path`（拒绝 `..` / `\0` / 绝对路径） → `canonicalize`（解析符号链接） → `check_file_allowed`（前缀白名单：HOME / DESKTOP / DOCUMENT）
* 文件扩展名白名单：`md` / `txt` / `json`（读+写均限制）
* 文件大小限制：10MB（读+写）
* `list_md_files` 上限：10000 条目
* `Editor.tsx` 的 `sanitizeMarkdown()` 在内容进入 store 前净化——保护围栏代码块不受影响
* `package.json` overrides 强制 `dompurify@^3.4.11` 修复 CVE-2025-15599

### 拖拽排序

* 依赖 `@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities`
* `PointerSensor` 设 `activationConstraint: { distance: 5 }` 防止点击误触拖拽
* `KeyboardSensor` 使用 `sortableKeyboardCoordinates` 支持键盘排序
* 排序持久化：`saveOrder(dir, order)` → `.readmd_order.json`；`readOrder(dir)` 加载，文件损坏/缺失时降级为字母排序
* `setFileList()` 自动修剪已删除文件、追加新文件到 `fileOrder` 末尾

### NSIS 打包配置

* `tauri.conf.json` → `bundle.active: true` **必须设置**，否则 Tauri 只输出 exe 不生成安装包
* `bundle.targets: "nsis"` 使用内置 NSIS 打包器（无需外部工具）
* `bundle.windows.nsis.installMode: "currentUser"` 无需管理员权限

### Vite 开发服务器

* Vite 配置：`vite.config.ts`，端口 1420（`strictPort: true` 不会自动切换）
* `host` 默认 `127.0.0.1`（仅本地）；远程调试时显式设 `TAURI_DEV_HOST` 环境变量
* 若端口被占用，用 `netstat -ano | grep 1420` 找 PID，`Stop-Process -Id <PID>` 终止

### 窗口 API

* 窗口操作（close / minimize / toggleMaximize / isMaximized / onResized）必须使用 `getCurrentWindow` from `@tauri-apps/api/window`
* 窗口实例在组件内用 `useRef` 初始化：`const winRef = useRef<Window>(getCurrentWindow())`
* `@tauri-apps/api/webviewWindow` 用于 WebView 内容操作，**不包含窗口控制方法**

### 键盘快捷键

* `Ctrl+S` — 保存
* `Ctrl+O` — 打开文件夹（通过 `readmd:open-folder` CustomEvent）
* `Ctrl+/` — 切换源码模式
* `Ctrl+Shift+F` — 切换侧栏
