---
name: tauri-typecheck
description: 同时运行前端 TypeScript 类型检查和后端 Rust cargo check，确保两端代码无类型错误
disable-model-invocation: false
---

# tauri-typecheck

同时运行 readmd 项目的前端和后端类型检查。

## 工作流

### 步骤 1：前端 TypeScript 类型检查

```bash
npx tsc --noEmit
```

- 配置文件：`tsconfig.json`（`strict: true`）
- 检查范围：`src/` 目录下所有 `.ts`/`.tsx` 文件

### 步骤 2：后端 Rust 类型检查

```bash
cd src-tauri && cargo check 2>&1
```

- 配置文件：`src-tauri/Cargo.toml`
- 检查范围：`src-tauri/src/` 下所有 `.rs` 文件
- 如果 `cargo check` 因网络问题失败（如 DNS 解析），尝试设置镜像：
  ```bash
  # 检查是否已配置镜像
  git config --get-regexp 'cargo' || echo "未配置 cargo 镜像"
  ```

### 步骤 3：报告

汇总两端的检查结果：
- ✅ 两端通过 → "类型检查全部通过"
- ❌ 前端失败 → 列出 tsc 错误（文件:行号）
- ❌ 后端失败 → 列出 cargo check 错误
