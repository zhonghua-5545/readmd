import { useEffect, useState } from "react";
import { useEditorStore } from "../stores/editorStore";
import { useFileIO } from "../hooks/useFileIO";

export default function Sidebar() {
  const { fileList, workingDir, fileName, sidebarOpen, toggleSidebar, openFile } =
    useEditorStore();
  const { readFile, listFiles, deleteFile } = useFileIO();
  const [newFileName, setNewFileName] = useState("");
  const [creating, setCreating] = useState(false);

  // 目录变化时刷新文件列表
  useEffect(() => {
    if (workingDir) {
      listFiles(workingDir);
    }
  }, [workingDir]);

  if (!sidebarOpen) return null;

  /** 点击打开文件 */
  async function handleOpenFile(name: string) {
    if (!workingDir) return;
    const path = `${workingDir}/${name}`;
    try {
      const content = await readFile(path);
      openFile(path, name, content);
    } catch (e) {
      alert(`打开失败: ${e}`);
    }
  }

  /** 新建文件 */
  async function handleCreate() {
    const name = newFileName.trim();
    if (!name || !workingDir) return;
    const finalName = name.endsWith(".md") ? name : name + ".md";
    const path = `${workingDir}/${finalName}`;
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("write_file", { path, content: "" });
      setNewFileName("");
      setCreating(false);
      await listFiles(workingDir);
    } catch (e) {
      alert(`创建失败: ${e}`);
    }
  }

  /** 删除文件 */
  async function handleDelete(name: string, e: React.MouseEvent) {
    e.stopPropagation();
    if (!workingDir) return;
    if (!confirm(`确定删除 "${name}"？`)) return;
    const path = `${workingDir}/${name}`;
    try {
      await deleteFile(path);
      await listFiles(workingDir);
    } catch (e) {
      alert(`删除失败: ${e}`);
    }
  }

  return (
    <div className="w-56 flex-shrink-0 border-r border-gray-200 dark:border-gray-700
                    bg-gray-50 dark:bg-gray-800 flex flex-col">
      {/* 头部 */}
      <div className="flex items-center justify-between px-3 py-2 border-b
                      border-gray-200 dark:border-gray-700">
        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
          文件
        </span>
        <div className="flex gap-1">
          <button
            onClick={() => setCreating(!creating)}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-sm
                       w-6 h-6 flex items-center justify-center rounded"
            title="新建文件"
          >
            +
          </button>
          <button
            onClick={toggleSidebar}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-sm
                       w-6 h-6 flex items-center justify-center rounded"
            title="关闭侧栏"
          >
            ×
          </button>
        </div>
      </div>

      {/* 新建输入框 */}
      {creating && (
        <div className="px-3 py-2 border-b border-gray-200 dark:border-gray-700">
          <input
            className="w-full text-xs px-2 py-1 border border-gray-300 dark:border-gray-600
                       rounded bg-white dark:bg-gray-700 outline-none
                       focus:border-blue-400"
            placeholder="文件名.md"
            value={newFileName}
            onChange={(e) => setNewFileName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCreate();
              if (e.key === "Escape") { setCreating(false); setNewFileName(""); }
            }}
            autoFocus
          />
        </div>
      )}

      {/* 文件列表 */}
      <div className="flex-1 overflow-y-auto py-1">
        {fileList.length === 0 && (
          <div className="px-3 py-4 text-xs text-gray-400 text-center">
            {workingDir ? "无 .md 文件" : "请打开文件夹"}
          </div>
        )}
        {fileList.map((name) => (
          <div
            key={name}
            onClick={() => handleOpenFile(name)}
            className={`group flex items-center justify-between px-3 py-1.5 cursor-pointer
                       text-sm transition-colors
                       ${name === fileName
                         ? "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300"
                         : "hover:bg-gray-100 dark:hover:bg-gray-700/50 text-gray-700 dark:text-gray-300"
                       }`}
          >
            <span className="truncate flex-1">📄 {name}</span>
            <button
              onClick={(e) => handleDelete(name, e)}
              className="opacity-0 group-hover:opacity-100 text-gray-400
                         hover:text-red-500 text-xs ml-2"
              title="删除"
            >
              🗑
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
