import { invoke } from "@tauri-apps/api/core";
import { useEditorStore } from "../stores/editorStore";

export function useFileIO() {
  /** 读取文件 */
  async function readFile(path: string): Promise<string> {
    const content: string = await invoke("read_file", { path });
    return content;
  }

  /** 写入当前内容 */
  async function saveFile(): Promise<void> {
    const { filePath, content } = useEditorStore.getState();
    if (!filePath) throw new Error("没有打开的文件");
    await invoke("write_file", { path: filePath, content });
    useEditorStore.getState().markClean();
  }

  /** 另存为 */
  async function saveFileAs(path: string): Promise<void> {
    const { content } = useEditorStore.getState();
    await invoke("write_file", { path, content });
    const name = path.split(/[/\\]/).pop() || path;
    useEditorStore.getState().openFile(path, name, content);
  }

  /** 列出目录中的 .md 文件 */
  async function listFiles(dir: string): Promise<string[]> {
    const files: string[] = await invoke("list_md_files", { dir });
    useEditorStore.getState().setFileList(files);
    return files;
  }

  /** 获取文件所在目录 */
  async function getParentDir(path: string): Promise<string> {
    const dir: string = await invoke("get_parent_dir", { path });
    return dir;
  }

  /** 删除文件 */
  async function deleteFile(path: string): Promise<void> {
    await invoke("delete_file", { path });
  }

  /** 重命名文件 */
  async function renameFile(oldPath: string, newPath: string): Promise<void> {
    await invoke("rename_file", { oldPath, newPath });
  }

  /** 检查文件是否存在 */
  async function fileExists(path: string): Promise<boolean> {
    const exists: boolean = await invoke("file_exists", { path });
    return exists;
  }

  return {
    readFile,
    saveFile,
    saveFileAs,
    listFiles,
    getParentDir,
    deleteFile,
    renameFile,
    fileExists,
  };
}
