import { useEffect, useRef, useCallback } from "react";
import { Editor, rootCtx, defaultValueCtx } from "@milkdown/kit/core";
import { commonmark } from "@milkdown/kit/preset/commonmark";
import { gfm } from "@milkdown/kit/preset/gfm";
import { history } from "@milkdown/kit/plugin/history";
import { clipboard } from "@milkdown/kit/plugin/clipboard";
import { listener, listenerCtx } from "@milkdown/kit/plugin/listener";
import { prism } from "@milkdown/plugin-prism";
import { math } from "@milkdown/plugin-math";
import { useEditorStore } from "../stores/editorStore";

import "katex/dist/katex.min.css";

const MILKDOM_EDITOR_ID = "milkdown-editor";

export default function MarkdownEditor() {
  const editorRef = useRef<Editor | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const content = useEditorStore((s) => s.content);
  const sourceMode = useEditorStore((s) => s.sourceMode);
  const setContent = useEditorStore((s) => s.setContent);
  const markClean = useEditorStore((s) => s.markClean);
  const toggleSourceMode = useEditorStore((s) => s.toggleSourceMode);
  const toggleSidebar = useEditorStore((s) => s.toggleSidebar);
  const theme = useEditorStore((s) => s.theme);

  // 自动保存：3 秒无操作后保存
  const autoSave = useCallback(() => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      const state = useEditorStore.getState();
      if (state.isDirty && state.filePath) {
        try {
          const { invoke } = await import("@tauri-apps/api/core");
          await invoke("write_file", {
            path: state.filePath,
            content: state.content,
          });
          state.markClean();
        } catch (e) {
          console.error("自动保存失败:", e);
        }
      }
    }, 3000);
  }, []);

  // 初始化 Milkdown
  useEffect(() => {
    if (editorRef.current) return;

    Editor.make()
      .config((ctx) => {
        ctx.set(rootCtx, `#${MILKDOM_EDITOR_ID}`);
        ctx.set(defaultValueCtx, content);
        const listenerManager = ctx.get(listenerCtx);
        listenerManager.markdownUpdated((_, markdown) => {
          setContent(markdown);
          autoSave();
        });
      })
      .use(commonmark)
      .use(gfm)
      .use(history)
      .use(clipboard)
      .use(listener)
      .use(prism)
      .use(math)
      .create()
      .then((editor) => {
        editorRef.current = editor;
      });

    return () => {
      editorRef.current?.destroy();
      editorRef.current = null;
    };
  }, []);

  // 同步主题到 Prism CSS
  useEffect(() => {
    const existingLink = document.getElementById("prism-theme") as HTMLLinkElement;
    if (!existingLink) {
      const link = document.createElement("link");
      link.id = "prism-theme";
      link.rel = "stylesheet";
      link.href = theme === "dark"
        ? "https://cdn.jsdelivr.net/npm/prismjs@1/themes/prism-tomorrow.css"
        : "https://cdn.jsdelivr.net/npm/prismjs@1/themes/prism.css";
      document.head.appendChild(link);
    } else {
      existingLink.href = theme === "dark"
        ? "https://cdn.jsdelivr.net/npm/prismjs@1/themes/prism-tomorrow.css"
        : "https://cdn.jsdelivr.net/npm/prismjs@1/themes/prism.css";
    }
  }, [theme]);

  // 键盘快捷键
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key === "s" && !e.shiftKey) {
        e.preventDefault();
        const state = useEditorStore.getState();
        if (state.filePath) {
          import("@tauri-apps/api/core").then(({ invoke }) => {
            invoke("write_file", { path: state.filePath, content: state.content })
              .then(() => state.markClean());
          });
        }
      }

      if (mod && e.key === "/") {
        e.preventDefault();
        toggleSourceMode();
      }

      if (mod && e.shiftKey && e.key === "F") {
        e.preventDefault();
        toggleSidebar();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleSourceMode, toggleSidebar]);

  // 清理定时器
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleSourceChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setContent(e.target.value);
      autoSave();
    },
    [setContent, autoSave]
  );

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-white dark:bg-gray-900">
      {sourceMode ? (
        <textarea
          className="flex-1 w-full p-8 font-mono text-sm resize-none outline-none
                     bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-gray-100
                     leading-relaxed"
          value={content}
          onChange={handleSourceChange}
          placeholder="输入 Markdown..."
        />
      ) : (
        <div className="flex-1 overflow-auto">
          <div id={MILKDOM_EDITOR_ID} className="editor" />
        </div>
      )}
    </div>
  );
}
