import { create } from "zustand";

export interface EditorState {
  // 当前文件
  filePath: string | null;
  fileName: string | null;
  content: string;
  isDirty: boolean;

  // 工作目录（最近打开的文件夹）
  workingDir: string | null;

  // 文件树
  fileList: string[];
  fileOrder: string[];

  // UI 状态
  theme: "light" | "dark";
  sidebarOpen: boolean;
  sourceMode: boolean;

  // 动作
  setFilePath: (path: string | null) => void;
  setFileName: (name: string | null) => void;
  setContent: (content: string) => void;
  markClean: () => void;
  setWorkingDir: (dir: string) => void;
  setFileList: (files: string[]) => void;
  setFileOrder: (order: string[]) => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;
  toggleSourceMode: () => void;
  openFile: (path: string, name: string, content: string) => void;
  closeFile: () => void;
}

export const useEditorStore = create<EditorState>((set) => ({
  filePath: null,
  fileName: null,
  content: "",
  isDirty: false,
  workingDir: null,
  fileList: [],
  fileOrder: [],
  theme: (localStorage.getItem("readmd-theme") as "light" | "dark") || "light",
  sidebarOpen: true,
  sourceMode: false,

  setFilePath: (filePath) => set({ filePath }),
  setFileName: (fileName) => set({ fileName }),
  setContent: (content) => set({ content, isDirty: true }),
  markClean: () => set({ isDirty: false }),
  setWorkingDir: (workingDir) => set({ workingDir }),
  setFileList: (fileList) =>
    set((state) => {
      // 从排序中修剪已删除的文件，追加新文件到末尾
      const pruned = state.fileOrder.filter((f) => fileList.includes(f));
      const newcomers = fileList
        .filter((f) => !pruned.includes(f))
        .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
      return { fileList, fileOrder: [...pruned, ...newcomers] };
    }),

  setFileOrder: (fileOrder) => set({ fileOrder }),

  toggleTheme: () =>
    set((s) => {
      const next = s.theme === "light" ? "dark" : "light";
      localStorage.setItem("readmd-theme", next);
      return { theme: next };
    }),

  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  toggleSourceMode: () => set((s) => ({ sourceMode: !s.sourceMode })),

  openFile: (filePath, fileName, content) =>
    set({ filePath, fileName, content, isDirty: false, sourceMode: false }),

  closeFile: () =>
    set({ filePath: null, fileName: null, content: "", isDirty: false }),
}));
