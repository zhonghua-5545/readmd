import { useEditorStore } from "../stores/editorStore";
import { useFileIO } from "../hooks/useFileIO";

export default function TitleBar() {
  const { fileName, isDirty, theme, toggleTheme, sidebarOpen, toggleSidebar } =
    useEditorStore();
  const { saveFile, listFiles } = useFileIO();

  async function handleOpenFolder() {
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const dir = await open({ directory: true, title: "选择工作目录" });
      if (dir && typeof dir === "string") {
        const store = useEditorStore.getState();
        store.setWorkingDir(dir);
        await listFiles(dir);
      }
    } catch (e) {
      console.error("打开文件夹失败:", e);
    }
  }

  async function handleSave() {
    try {
      await saveFile();
    } catch (e) {
      console.error("保存失败:", e);
    }
  }

  return (
    <div className="h-10 flex items-center justify-between px-3
                    bg-gray-100 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700
                    select-none drag-region">
      <div className="flex items-center gap-3 no-drag">
        <button
          onClick={toggleSidebar}
          className={`text-sm px-1.5 py-0.5 rounded transition-colors
                     ${sidebarOpen
                       ? "bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200"
                       : "text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                     }`}
          title="切换侧栏 (Ctrl+Shift+F)"
        >
          ☰
        </button>
        <span className="text-sm font-medium text-gray-700 dark:text-gray-200 select-none">
          {fileName || "readmd"} {isDirty && "●"}
        </span>
      </div>
      <div className="flex items-center gap-1 no-drag">
        <button
          onClick={handleOpenFolder}
          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-xs
                     px-2 py-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700"
          title="打开文件夹 (Ctrl+O)"
        >
          📂
        </button>
        <button
          onClick={handleSave}
          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-xs
                     px-2 py-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700"
          title="保存 (Ctrl+S)"
        >
          💾
        </button>
        <button
          onClick={toggleTheme}
          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-xs
                     px-2 py-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700"
          title="切换主题"
        >
          {theme === "light" ? "🌙" : "☀️"}
        </button>
      </div>
    </div>
  );
}
