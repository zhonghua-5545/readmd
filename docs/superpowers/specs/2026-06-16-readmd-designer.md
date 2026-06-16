# readmd — Markdown WYSIWYG 编辑器设计文档

> 日期：2026-06-16 | 状态：已确认

## 1. 产品定位

一个短小精悍的桌面 Markdown 所见即所得编辑器，类似 Typora 的编辑体验，但更轻量。

## 2. 核心决策

| 决策项 | 选择 | 理由 |
|--------|------|------|
| 形态 | Tauri 桌面应用 | 打包体积 ~15-20MB，远小于 Electron 的 150MB |
| 编辑器 | Milkdown (ProseMirror) | 专为 Markdown 设计，表格/任务列表/公式有现成插件 |
| 布局 | 左侧文件树 + 右侧编辑区 | 侧栏可收起，兼顾效率与专注 |
| 语法级别 | 扩展语法 | 基础 + 表格 + 任务列表 + 脚注 + LaTeX 数学 |
| 规模原则 | 适度精简 | 不臃肿，功能够用，启动快 |

## 3. 架构

```
┌─────────────────────────────────────────┐
│  🖥️ Frontend (WebView — Edge WebView2)  │
│  ┌──────┐ ┌──────────────────────────┐ │
│  │文件树 │ │  Milkdown WYSIWYG 编辑器  │ │
│  │Sidebar│ │  (React + Zustand)       │ │
│  └──────┘ └──────────────────────────┘ │
├─────────────────────────────────────────┤
│  🦀 Tauri Core (Rust)                  │
│  · 文件读写/监控  · 原生菜单/快捷键    │
│  · 导出 PDF/HTML · 最近文件记录        │
├─────────────────────────────────────────┤
│  💾 本地文件系统（.md + JSON 配置）    │
└─────────────────────────────────────────┘
```

- Markdown 解析全部在前端完成，Rust 不碰内容
- 文件 I/O 走 Tauri invoke，沙箱隔离
- 用系统 WebView2，不捆绑 Chromium
- 配置用 JSON 文件，不引入数据库

## 4. 技术栈

| 层面 | 选型 | 说明 |
|------|------|------|
| 桌面壳 | Tauri v2 | Rust 后端 + 系统 WebView |
| 打包 | Vite | 快，Tauri 官方推荐 |
| UI 框架 | React 18 + TypeScript | 生态成熟 |
| 样式 | Tailwind CSS | 原子化，不产生冗余 |
| 状态管理 | Zustand (~5KB) | 极简无 boilerplate |
| 编辑器 | Milkdown | 专为 Markdown WYSIWYG 设计 |
| 数学渲染 | KaTeX | 比 MathJax 快 10 倍 |
| 代码高亮 | Shiki | VS Code 同款引擎 |
| 导出 | 系统打印 API | 无需额外 PDF 库 |

## 5. 功能清单

### 5.1 编辑核心

| 功能 | 交互方式 |
|------|---------|
| 标题 H1-H6 | `Ctrl+1~6` / `# ` 自动转换 |
| 加粗/斜体 | `Ctrl+B` / `Ctrl+I` / 选中浮动工具栏 |
| 有序/无序列表 | `- ` / `1. ` 自动开始 |
| 引用 | `> ` 自动识别 |
| 代码块 | ``` ` ``` ` 自动创建围栏 + Shiki 高亮 |
| 链接/图片 | `Ctrl+K` 弹窗 / 拖拽粘贴 |
| 表格 | 管道符自动对齐，行列增删工具栏 |
| 任务列表 | `- [ ] ` 渲染为可点击复选框 |
| 数学公式 | `$ ` 行内 / `$$ ` 块级，KaTeX 渲染 |
| 脚注 | `[^1]` 自动编号，底部渲染 |

### 5.2 文件管理

| 操作 | 快捷键 |
|------|--------|
| 打开文件夹 | `Ctrl+O` |
| 新建文件 | `Ctrl+N` |
| 保存 | `Ctrl+S` |
| 另存为 | `Ctrl+Shift+S` |
| 自动保存 | 停止输入 3 秒后自动写入 |

### 5.3 界面

| 功能 | 说明 |
|------|------|
| 深色/浅色主题 | 一键切换 |
| 专注模式 | `Ctrl+Shift+F` 隐藏侧栏 |
| 源码切换 | `Ctrl+/` 查看原始 Markdown |

## 6. 项目结构

```
readmd/
├── src-tauri/          # Rust 后端
│   ├── src/main.rs     # 窗口、菜单、文件命令
│   └── Cargo.toml      # tauri + serde + 文件库
├── src/                # 前端
│   ├── App.tsx         # 根布局
│   ├── components/
│   │   ├── Sidebar.tsx      # 文件树
│   │   ├── Editor.tsx       # Milkdown 封装
│   │   ├── Toolbar.tsx      # 浮动工具栏
│   │   └── TitleBar.tsx     # 标题栏
│   ├── stores/
│   │   └── editorStore.ts   # Zustand 状态
│   ├── hooks/
│   │   └── useFileIO.ts     # Tauri invoke
│   └── styles/
│       └── global.css       # Tailwind
├── package.json
├── index.html
└── vite.config.ts
```

## 7. 不做的事情（YAGNI）

- 不做插件系统
- 不做多窗口独立进程
- 不做数据库存储（JSON 配置足矣）
- 不做协作编辑
- 不做版本对比/差异
- 不做 Mermaid 图表（C 级语法，暂不纳入）
