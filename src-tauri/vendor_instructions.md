# 离线 Vendor 操作指南

## 背景问题

Windows 安全软件（如杀毒/EDR）会在 **libcurl 的 `curl_global_init()` 阶段**拦截线程创建（`getaddrinfo() thread failed to start`），导致 cargo 无法建立任何网络连接。这不是 DNS 或镜像问题——更换 sparse/git 协议、配置国内镜像均无效，因为拦截发生在更底层的 socket 线程初始化。

**诊断关键**：
- ❌ 不是 DNS 解析失败 → 换镜像没用
- ❌ 不是 HTTP 代理问题 → `CARGO_HTTP_MULTIPLEXING=false` 没用  
- ✅ 是 libcurl 内置线程被安全软件拦截 → 唯一解：离线依赖

## 方案对比

| 方案 | 原理 | 结果 |
|------|------|------|
| 国内镜像 (Tsinghua/USTC/Aliyun) | 换 cargo 源 | ❌ 线程拦截在更底层 |
| sparse 协议 (`sparse+https://`) | 用 HTTPS 代替 git | ❌ 同样被拦截 |
| git CLI 替代 (`net.git-fetch-with-cli = true`) | 用外部 git 不走 libcurl | ❌ crate 下载仍然走 libcurl |
| **WSL 下载 + cargo vendor** | 用 WSL 独立网络栈下载 | ✅ 成功 |
| **手动解包 .crate + 生成 checksum** | 绕过 cargo vendor 命令 | ❌ 缺少 feature 声明等元数据 |

## 完整操作流程

### 第一步：准备 WSL 环境

```bash
# Windows 上安装 WSL
wsl --install -d Ubuntu-24.04

# 进入 WSL 后初始化
wsl
# 创建用户，设置密码

# 配置 Tsinghua 镜像加速下载
mkdir -p ~/.cargo
cat > ~/.cargo/config.toml << 'EOF'
[source.crates-io]
replace-with = 'tuna-sparse'

[source.tuna-sparse]
registry = 'sparse+https://mirrors.tuna.tsinghua.edu.cn/crates.io-index/'

[net]
git-fetch-with-cli = true
EOF

# 安装 Rust
export RUSTUP_DIST_SERVER=https://mirrors.tuna.tsinghua.edu.cn/rustup
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source ~/.cargo/env

# 安装 Tauri 系统依赖
sudo apt-get update
sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev \
  librsvg2-dev patchelf libssl-dev libgtk-3-dev libsoup-3.0-dev \
  libjavascriptcoregtk-4.1-dev
```

### 第二步：在 WSL 中 vendor 所有依赖

```bash
# 复制项目到 WSL（不要从 /mnt/c/ 直接操作，避免 UNC 路径问题）
cp -r /mnt/e/test/vscode/readmd ~/readmd
cd ~/readmd/src-tauri

# 生成 Cargo.lock（如果还没有）
cargo check  # 会通过网络下载并生成完整 lock 文件

# 确保 vendor 前移除任何旧的 vendor 配置
# .cargo/config.toml 此时应该只有镜像配置，不要有 vendor 替换

# 执行 vendor（下载并解包所有依赖到 vendor/ 目录）
CARGO_NET_TIMEOUT=120 cargo vendor vendor/

# 验证 vendor 完整性
ls vendor/ | wc -l  # 应该是 ~448 个 crate

# 打包 vendor
tar -czf readmd-vendor-final.tar.gz vendor/ Cargo.lock

# 复制到 Windows 可访问路径
cp readmd-vendor-final.tar.gz /mnt/e/test/vscode/readmd/src-tauri/
```

### 第三步：在 Windows 上配置离线构建

```bash
# 解压 vendor
cd E:/test/vscode/readmd/src-tauri
tar -xzf readmd-vendor-final.tar.gz

# 配置 cargo 使用 vendor 源（项目级别）
# 创建/更新 src-tauri/.cargo/config.toml：
cat > .cargo/config.toml << 'EOF'
[source.crates-io]
replace-with = 'vendored-sources'

[source.vendored-sources]
directory = 'vendor'
EOF
```

### 第四步：准备图标和构建

```bash
# Tauri Windows 构建需要两个图标文件：
# - icons/icon.png (32x32 RGBA PNG)
# - icons/icon.ico (Windows ICO 格式，含 BMP DIB 数据)

# 在 Windows 上执行构建
cd E:/test/vscode/readmd
npm run build          # 前端构建（TypeScript + Vite）
cd src-tauri
cargo check            # 验证 vendor 依赖完整性
cargo build            # debug 编译
cd ..
npm run tauri build    # 完整打包（含 release 编译）
```

## 关键踩坑记录

### 1. 手动 vendor 不可行
直接解包 `~/.cargo/registry/cache/*.crate` 文件并手动生成 `.cargo-checksum.json` 会失败，因为：
- `.crate` 包内没有 `.cargo-checksum.json`
- 即使从 Cargo.lock 提取 checksum 并生成，crate 的 `Cargo.toml` 中的 feature 声明仍会缺失
- 典型错误：`package depends on objc2-ui-kit with feature UIApplication but objc2-ui-kit does not have that feature`
- **结论：必须用 `cargo vendor` 命令，不能手动模拟**

### 2. cargo vendor 的网络超时  
- 某些 crate 从 `static.crates.io` 下载很慢
- 解决：`CARGO_NET_TIMEOUT=120 cargo vendor vendor/`
- 首次下载会缓存，重试可复用缓存

### 3. WSL ↔ Windows 文件路径
- WSL 中操作 `/mnt/e/...` 路径时，npm 可能错误调用 Windows 版 Node.js
- 解决：将项目 `cp` 到 WSL 原生文件系统 `~/readmd/`
- 同理，vendor 打包后先 cp 到 `/mnt/e/` 再在 Windows 操作

### 4. 图标文件
- `cargo check` 只验证 Rust 编译，不需要图标
- `cargo build` / `tauri build` 需要：
  - `icons/icon.png` — 32x32 RGBA PNG（color type 6）
  - `icons/icon.ico` — Windows 资源文件，ICO 格式含 BMP DIB
- 纯 Python（无 Pillow）即可生成：`struct` + `zlib` 生成 PNG，手动构建 ICO header + BMP DIB

### 5. vendor 是"全有或全无"模式
- `cargo vendor` 只要有一个 crate 下载失败就不会创建 vendor 目录
- 必须重试直到全部成功
- 网络问题是主要障碍——用超时 + 重试解决

## 后续维护

当 `Cargo.toml` 中依赖更新时，需要：
1. 在 WSL 中重新 `cargo vendor` 生成新的 vendor 目录
2. 重新打包并复制到 Windows
3. 旧的 vendor 目录可以直接删除替换
