import { invoke } from "@tauri-apps/api/core";
import { useEditorStore } from "../stores/editorStore";

/** 读取文件内容 */
export async function readFile(path: string): Promise<string> {
  const content: string = await invoke("read_file", { path });
  return content;
}

/** 写入当前内容 */
export async function saveFile(): Promise<void> {
  const { filePath, content, markClean } = useEditorStore.getState();
  if (!filePath) throw new Error("没有打开的文件");
  await invoke("write_file", { path: filePath, content });
  markClean();
}

/** 列出目录中的 .md 文件 */
export async function listFiles(dir: string): Promise<string[]> {
  const files: string[] = await invoke("list_md_files", { dir });
  useEditorStore.getState().setFileList(files);
  return files;
}

/** 删除文件 */
export async function deleteFile(path: string): Promise<void> {
  await invoke("delete_file", { path });
}
