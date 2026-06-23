import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import { useEditorStore } from "../stores/editorStore";
import { saveFile, listFiles, openFileInDir } from "../utils/fileIO";

const winLabel = getCurrentWindow().label;

export default function TitleBar() {
  const fileName = useEditorStore((s) => s.fileName);
  const isDirty = useEditorStore((s) => s.isDirty);
  const theme = useEditorStore((s) => s.theme);
  const toggleTheme = useEditorStore((s) => s.toggleTheme);
  const sidebarOpen = useEditorStore((s) => s.sidebarOpen);
  const toggleSidebar = useEditorStore((s) => s.toggleSidebar);
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      try {
        const w = getCurrentWindow();
        const m = await invoke<boolean>("plugin:window|is_maximized", { label: winLabel });
        if (!cancelled) setMaximized(m);
        unlisten = await w.onResized(async () => {
          if (!cancelled) {
            setMaximized(await invoke<boolean>("plugin:window|is_maximized", { label: winLabel }));
          }
        });
      } catch (e) {
        if (!cancelled) console.error("初始化窗口状态监听失败:", e);
      }
    })();
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  // 监听来自 Editor 的 Ctrl+O 快捷键
  useEffect(() => {
    const handler = () => handleOpenFolder();
    window.addEventListener("readmd:open-folder", handler);
    return () => window.removeEventListener("readmd:open-folder", handler);
  }, []);

  async function handleOpenFolder() {
    try {
      const dir = await open({ directory: true, title: "选择工作目录" });
      if (dir && typeof dir === "string") {
        useEditorStore.getState().setWorkingDir(dir);
        const files = await listFiles(dir);
        if (files.length > 0) {
          await openFileInDir(dir, files[0]).catch((e) =>
            console.error("自动打开首文件失败:", e)
          );
        }
      }
    } catch (e) {
      console.error("打开文件夹失败:", e);
    }
  }

  async function handleSave() {
    await saveFile().catch((e) => alert("保存失败: " + e));
  }

  async function handleMinimize() {
    await invoke("plugin:window|minimize", { label: winLabel })
      .catch((e) => alert("最小化失败: " + e));
  }

  async function handleToggleMaximize() {
    await invoke("plugin:window|toggle_maximize", { label: winLabel })
      .catch((e) => alert("最大化失败: " + e));
  }

  async function handleClose() {
    await saveFile().catch((e) => alert("保存失败: " + e));
    await invoke("plugin:window|close", { label: winLabel })
      .catch((e) => alert("关闭失败: " + e));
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
        {/* 窗口控制 */}
        <span className="w-px h-4 bg-gray-300 dark:bg-gray-600 mx-1" />
        <button
          onClick={handleMinimize}
          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-sm
                     px-2 py-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
          title="最小化"
        >
          ─
        </button>
        <button
          onClick={handleToggleMaximize}
          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-sm
                     px-2 py-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
          title={maximized ? "还原" : "最大化"}
        >
          {maximized ? "❐" : "□"}
        </button>
        <button
          onClick={handleClose}
          className="text-red-400 dark:text-red-300 hover:text-white hover:bg-red-500 text-sm
                     px-2.5 py-1 rounded transition-colors"
          title="退出程序"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
