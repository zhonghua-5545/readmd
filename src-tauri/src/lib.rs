use std::fs;
use std::path::{Path, PathBuf};

const MAX_FILE_SIZE: u64 = 10 * 1024 * 1024; // 10 MB
const MAX_DIR_ENTRIES: usize = 10000;

/// 校验路径不包含 ".." 或根组件，拒绝绝对路径和空路径。
fn validate_path(path: &str) -> Result<(), String> {
    if path.is_empty() {
        return Err("路径不能为空".into());
    }
    if path.contains('\0') {
        return Err("路径包含非法字符".into());
    }
    let p = Path::new(path);
    for component in p.components() {
        match component {
            std::path::Component::ParentDir => {
                return Err("路径遍历被拒绝".into());
            }
            std::path::Component::RootDir | std::path::Component::Prefix(_) => {
                return Err("不支持绝对路径".into());
            }
            _ => {}
        }
    }
    Ok(())
}

/// 获取允许访问的目录列表：HOME、Documents、Desktop
fn allowed_dirs() -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    if let Some(h) = dirs::home_dir() { dirs.push(h); }
    if let Some(d) = dirs::document_dir() { dirs.push(d); }
    if let Some(d) = dirs::desktop_dir() { dirs.push(d); }
    dirs
}

/// 校验文件操作限制在允许的目录范围内。
/// 先 canonicalize 解析符号链接，再检查路径前缀。
fn check_file_allowed(raw_path: &str) -> Result<PathBuf, String> {
    validate_path(raw_path)?;
    let canonical = PathBuf::from(raw_path)
        .canonicalize()
        .map_err(|_| "无法解析路径".to_string())?;
    // canonicalize 消除 .. 和符号链接后再次校验
    for component in canonical.components() {
        if let std::path::Component::ParentDir = component {
            return Err("路径遍历被拒绝".into());
        }
    }
    let allowed = allowed_dirs();
    if !allowed.iter().any(|d| canonical.starts_with(d)) {
        return Err("无权访问该路径".into());
    }
    Ok(canonical)
}

/// 校验扩展名白名单：仅允许 md / txt / json
fn check_extension(path: &Path, allowed: &[&str]) -> Result<(), String> {
    match path.extension().and_then(|e| e.to_str()) {
        Some(ext) if allowed.contains(&ext) => Ok(()),
        _ => Err("不支持的文件类型".into()),
    }
}

/// 校验文件大小不超过上限
fn check_file_size(path: &Path) -> Result<(), String> {
    let meta = fs::metadata(path).map_err(|_| "无法获取文件信息".to_string())?;
    if meta.len() > MAX_FILE_SIZE {
        return Err("文件过大".into());
    }
    Ok(())
}

// ── Tauri 命令 ──────────────────────────────────────────────────

/// 读取文件内容（仅限 md/txt/json，10MB 上限）
#[tauri::command]
fn read_file(path: String) -> Result<String, String> {
    let real = check_file_allowed(&path)?;
    check_extension(&real, &["md", "txt", "json"])?;
    check_file_size(&real)?;
    fs::read_to_string(&real).map_err(|_| "读取文件失败".to_string())
}

/// 写入文件内容（自动创建父目录，仅限 md/txt/json，10MB 上限）
#[tauri::command]
fn write_file(path: String, content: String) -> Result<(), String> {
    // 大小检查在写入前（不需要先读 metadata）
    if content.len() as u64 > MAX_FILE_SIZE {
        return Err("内容过大".into());
    }
    let real = check_file_allowed(&path)?;
    check_extension(&real, &["md", "txt", "json"])?;
    if let Some(parent) = real.parent() {
        fs::create_dir_all(parent).map_err(|_| "创建目录失败".to_string())?;
    }
    fs::write(&real, &content).map_err(|_| "写入文件失败".to_string())
}

/// 列出目录下所有 .md 文件（上限 10000 条）
#[tauri::command]
fn list_md_files(dir: String) -> Result<Vec<String>, String> {
    let real = check_file_allowed(&dir)?;
    if !real.is_dir() {
        return Err("路径不是目录".into());
    }
    let entries = fs::read_dir(&real).map_err(|_| "读取目录失败".to_string())?;
    let mut files: Vec<String> = Vec::new();
    for entry in entries {
        if files.len() >= MAX_DIR_ENTRIES {
            break;
        }
        let Ok(entry) = entry else { continue };
        let path = entry.path();
        if path.is_file() {
            if let Some(ext) = path.extension() {
                if ext == "md" {
                    if let Some(name) = path.file_name() {
                        files.push(name.to_string_lossy().to_string());
                    }
                }
            }
        }
    }
    files.sort_by(|a, b| a.to_lowercase().cmp(&b.to_lowercase()));
    Ok(files)
}

/// 删除文件
#[tauri::command]
fn delete_file(path: String) -> Result<(), String> {
    let real = check_file_allowed(&path)?;
    check_extension(&real, &["md", "txt", "json"])?;
    fs::remove_file(&real).map_err(|_| "删除文件失败".to_string())
}

/// 检查文件是否存在
#[tauri::command]
fn file_exists(path: String) -> bool {
    // 仅检查是否在允许范围内，不泄露路径是否存在的信息
    check_file_allowed(&path).map(|p| p.exists()).unwrap_or(false)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            read_file,
            write_file,
            list_md_files,
            delete_file,
            file_exists,
            // rename_file 和 get_parent_dir 前端未调用，不注册以减少攻击面
        ])
        .run(tauri::generate_context!())
        .expect("启动 readmd 失败");
}
