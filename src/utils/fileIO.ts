import { invoke } from "@tauri-apps/api/core";
import { useEditorStore } from "../stores/editorStore";

const ORDER_FILENAME = ".readmd_order.json";

/** 读取文件内容 */
export async function readFile(path: string): Promise<string> {
  try {
    const content: string = await invoke("read_file", { path });
    return content;
  } catch (e) {
    throw new Error(`读取文件失败 (${path}): ${e}`);
  }
}

/**
 * 保存当前文件内容到磁盘
 * 如果没有打开文件或无未保存更改，静默返回（安全可重复调用）
 */
export async function saveFile(): Promise<void> {
  const { filePath, content, isDirty, markClean } = useEditorStore.getState();
  if (!filePath || !isDirty) return;
  try {
    await invoke("write_file", { path: filePath, content });
    markClean();
  } catch (e) {
    throw new Error(`保存文件失败 (${filePath}): ${e}`);
  }
}

/** 从工作目录读取文件排序配置 */
export async function readOrder(dir: string): Promise<string[] | null> {
  const path = dir.replace(/[/\\]+$/, "") + "/" + ORDER_FILENAME;
  try {
    const exists: boolean = await invoke("file_exists", { path });
    if (!exists) return null;
    const raw: string = await invoke("read_file", { path });
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.order)) {
      return parsed.order.filter((s: unknown): s is string => typeof s === "string");
    }
    return null;
  } catch {
    return null;
  }
}

/** 将文件排序写入工作目录 */
export async function saveOrder(dir: string, order: string[]): Promise<void> {
  const path = dir.replace(/[/\\]+$/, "") + "/" + ORDER_FILENAME;
  try {
    await invoke("write_file", { path, content: JSON.stringify({ order }, null, 2) });
  } catch (e) {
    console.error("保存排序文件失败:", e);
  }
}

/**
 * 列出目录中的 .md 文件，同时更新 store.fileList 和 store.fileOrder
 * 注意：该函数有副作用——会隐式修改 Zustand store 中的 fileList 和 fileOrder
 */
export async function listFiles(dir: string): Promise<string[]> {
  try {
    const files: string[] = await invoke("list_md_files", { dir });
    const store = useEditorStore.getState();

    // 加载排序文件并合并
    const savedOrder = await readOrder(dir);
    if (savedOrder && savedOrder.length > 0) {
      const pruned = savedOrder.filter((f) => files.includes(f));
      const newcomers = files
        .filter((f) => !pruned.includes(f))
        .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
      store.setFileOrder([...pruned, ...newcomers]);
    } else {
      // 无排序文件时按字母排序
      const sorted = [...files].sort((a, b) =>
        a.toLowerCase().localeCompare(b.toLowerCase())
      );
      store.setFileOrder(sorted);
    }
    store.setFileList(files);
    return files;
  } catch (e) {
    throw new Error(`列出文件失败 (${dir}): ${e}`);
  }
}

/** 拼接目录路径和文件名，校验文件名不含路径遍历字符 */
export function joinPath(dir: string, name: string): string {
  // 拒绝包含路径遍历或分隔符的文件名
  if (name.includes("..") || name.includes("/") || name.includes("\\")) {
    throw new Error(`非法文件名: "${name}"——不允许路径遍历字符`);
  }
  return dir.replace(/[/\\]+$/, "") + "/" + name;
}

/**
 * 在指定目录中打开文件：先保存当前文件（如有脏数据），再读取新文件 → 写入编辑器状态
 */
export async function openFileInDir(dir: string, name: string): Promise<void> {
  await saveFile().catch((e) => console.error("切换前自动保存失败:", e));
  const path = joinPath(dir, name);
  const content = await readFile(path);
  useEditorStore.getState().openFile(path, name, content);
}

/** 删除文件 */
export async function deleteFile(path: string): Promise<void> {
  try {
    await invoke("delete_file", { path });
  } catch (e) {
    throw new Error(`删除文件失败 (${path}): ${e}`);
  }
}
