import { useEffect } from "react";
import TitleBar from "./components/TitleBar";
import Sidebar from "./components/Sidebar";
import MarkdownEditor from "./components/Editor";
import Toolbar from "./components/Toolbar";
import { useEditorStore } from "./stores/editorStore";

export default function App() {
  const theme = useEditorStore((s) => s.theme);

  // 同步主题类名到 <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);

  return (
    <div className="flex flex-col h-screen w-screen bg-white dark:bg-gray-900
                    text-gray-900 dark:text-gray-100 overflow-hidden">
      <TitleBar />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <MarkdownEditor />
      </div>
      <Toolbar />
    </div>
  );
}
