import { useEffect, useRef, useCallback } from "react";
import { Editor, rootCtx, defaultValueCtx } from "@milkdown/kit/core";
import { replaceAll } from "@milkdown/kit/utils";
import { commonmark } from "@milkdown/kit/preset/commonmark";
import { gfm } from "@milkdown/kit/preset/gfm";
import { history } from "@milkdown/kit/plugin/history";
import { clipboard } from "@milkdown/kit/plugin/clipboard";
import { listener, listenerCtx } from "@milkdown/kit/plugin/listener";
import { prism } from "@milkdown/plugin-prism";
import { math } from "@milkdown/plugin-math";
import { useEditorStore } from "../stores/editorStore";
import { saveFile } from "../utils/fileIO";

import "katex/dist/katex.min.css";
import "prismjs/themes/prism.css";

const MILKDOM_EDITOR_ID = "milkdown-editor";

/**
 * 净化 Markdown 内容：移除危险 HTML，保留代码块内内容不受影响。
 * 防御 XSS：去除 <script>、事件处理器 (onerror/onload)、javascript: 协议。
 */
const DANGEROUS_SCRIPT_RE = /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi;
const EVENT_HANDLER_RE = /\s+on\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;
const JS_URL_RE = /\bjavascript\s*:/gi;

function sanitizeMarkdown(md: string): string {
  // 1. 提取围栏代码块，保护其内容不被净化
  const fenceBlocks: string[] = [];
  const protected_ = md.replace(/```[\s\S]*?```/g, (match) => {
    fenceBlocks.push(match);
    return `__FENCE_${fenceBlocks.length - 1}__`;
  });

  // 2. 净化非代码块区域
  let sanitized = protected_
    .replace(DANGEROUS_SCRIPT_RE, "")
    .replace(EVENT_HANDLER_RE, "")
    .replace(JS_URL_RE, "blocked:");

  // 3. 还原代码块
  fenceBlocks.forEach((block, i) => {
    sanitized = sanitized.replace(`__FENCE_${i}__`, block);
  });

  return sanitized;
}

export default function MarkdownEditor() {
  const editorRef = useRef<Editor | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const filePath = useEditorStore((s) => s.filePath);
  const content = useEditorStore((s) => s.content);
  const sourceMode = useEditorStore((s) => s.sourceMode);
  const setContent = useEditorStore((s) => s.setContent);
  const toggleSourceMode = useEditorStore((s) => s.toggleSourceMode);
  const toggleSidebar = useEditorStore((s) => s.toggleSidebar);
  const theme = useEditorStore((s) => s.theme);

  // 自动保存：3 秒无操作后保存
  const autoSave = useCallback(() => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveFile().catch((e) => console.error("自动保存失败:", e));
    }, 3000);
  }, []);

  // 初始化 Milkdown（仅创建一次）
  useEffect(() => {
    let cancelled = false;

    Editor.make()
      .config((ctx) => {
        ctx.set(rootCtx, `#${MILKDOM_EDITOR_ID}`);
        ctx.set(defaultValueCtx, sanitizeMarkdown(content));
        const listenerManager = ctx.get(listenerCtx);
        listenerManager.markdownUpdated((_, markdown) => {
          // 净化后再进入 store，防止 XSS 载体被持久化
          const safe = sanitizeMarkdown(markdown);
          const current = useEditorStore.getState().content;
          if (safe !== current) {
            setContent(safe);
            autoSave();
          }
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
        if (!cancelled) editorRef.current = editor;
      })
      .catch((e) => console.error("Milkdown 编辑器初始化失败:", e));

    return () => {
      cancelled = true;
      editorRef.current?.destroy();
      editorRef.current = null;
    };
  }, []);

  // 切换文件时更新编辑器内容
  useEffect(() => {
    if (editorRef.current && filePath) {
      const latest = useEditorStore.getState().content;
      editorRef.current.action(replaceAll(latest));
    }
  }, [filePath]);

  // 同步主题：light → prism.css（静态导入），dark → prism-tomorrow.css（CDN）
  useEffect(() => {
    const darkId = "prism-theme-dark";
    if (theme === "dark") {
      let darkEl = document.getElementById(darkId) as HTMLLinkElement | null;
      if (!darkEl) {
        darkEl = document.createElement("link");
        darkEl.id = darkId;
        darkEl.rel = "stylesheet";
        darkEl.href = "https://cdn.jsdelivr.net/npm/prismjs@1/themes/prism-tomorrow.css";
        document.head.appendChild(darkEl);
      } else {
        darkEl.disabled = false;
      }
    } else {
      const darkEl = document.getElementById(darkId) as HTMLLinkElement | null;
      if (darkEl) darkEl.disabled = true;
    }
    // 不在每次主题切换时 remove()——仅 disabled 切换避免重复 CDN 请求
    return () => {
      // 组件卸载时才真正移除
    };
  }, [theme]);

  // 组件卸载时清理 Prism 深色主题 link
  useEffect(() => {
    const darkId = "prism-theme-dark";
    return () => {
      document.getElementById(darkId)?.remove();
    };
  }, []);

  // 键盘快捷键
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === "s" && !e.shiftKey) {
        e.preventDefault();
        saveFile().catch((err) => console.error("保存失败:", err));
      }
      if (mod && e.key === "/") {
        e.preventDefault();
        toggleSourceMode();
      }
      if (mod && e.key === "o" && !e.shiftKey) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("readmd:open-folder"));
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
      {/* 源码模式 textarea */}
      <textarea
        className="flex-1 w-full p-8 font-mono text-sm resize-none outline-none
                   bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-gray-100
                   leading-relaxed"
        style={{ display: sourceMode ? "block" : "none" }}
        value={content}
        onChange={handleSourceChange}
        placeholder="输入 Markdown..."
      />
      {/* WYSIWYG 编辑器——始终渲染防止 DOM 移除破坏 Milkdown 实例 */}
      <div className="flex-1 overflow-auto" style={{ display: sourceMode ? "none" : "block" }}>
        <div id={MILKDOM_EDITOR_ID} className="editor" />
      </div>
    </div>
  );
}
