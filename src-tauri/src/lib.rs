use std::fs;
use std::path::PathBuf;

/// 读取文件内容
#[tauri::command]
fn read_file(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| format!("无法读取文件: {}", e))
}

/// 写入文件内容（自动创建父目录）
#[tauri::command]
fn write_file(path: String, content: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("无法创建目录: {}", e))?;
    }
    fs::write(&path, &content).map_err(|e| format!("无法写入文件: {}", e))
}

/// 列出目录下所有 .md 文件
#[tauri::command]
fn list_md_files(dir: String) -> Result<Vec<String>, String> {
    let entries = fs::read_dir(&dir).map_err(|e| format!("无法读取目录: {}", e))?;
    let mut files: Vec<String> = Vec::new();
    for entry in entries {
        let entry = entry.map_err(|e| format!("无法读取条目: {}", e))?;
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

/// 获取文件所在目录
#[tauri::command]
fn get_parent_dir(path: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    match p.parent() {
        Some(parent) => Ok(parent.to_string_lossy().to_string()),
        None => Err("无法获取父目录".to_string()),
    }
}

/// 删除文件
#[tauri::command]
fn delete_file(path: String) -> Result<(), String> {
    fs::remove_file(&path).map_err(|e| format!("无法删除文件: {}", e))
}

/// 重命名文件
#[tauri::command]
fn rename_file(old_path: String, new_path: String) -> Result<(), String> {
    fs::rename(&old_path, &new_path).map_err(|e| format!("无法重命名: {}", e))
}

/// 检查文件是否存在
#[tauri::command]
fn file_exists(path: String) -> bool {
    PathBuf::from(&path).exists()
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
            get_parent_dir,
            delete_file,
            rename_file,
            file_exists,
        ])
        .run(tauri::generate_context!())
        .expect("启动 readmd 失败");
}
