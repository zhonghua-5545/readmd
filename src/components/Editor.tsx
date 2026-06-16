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
  const content = useEditorStore((s) => s.content);
  const sourceMode = useEditorStore((s) => s.sourceMode);
  const setContent = useEditorStore((s) => s.setContent);
  const theme = useEditorStore((s) => s.theme);

  // 初始化 Milkdown
  useEffect(() => {
    if (editorRef.current) return;

    Editor.make()
      .config((ctx) => {
        ctx.set(rootCtx, `#${MILKDOM_EDITOR_ID}`);
        ctx.set(defaultValueCtx, content);

        // 监听内容变化
        const listenerManager = ctx.get(listenerCtx);
        listenerManager.markdownUpdated((_, markdown) => {
          setContent(markdown);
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

  // 源码模式切换
  const handleSourceChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setContent(e.target.value);
    },
    [setContent]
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
