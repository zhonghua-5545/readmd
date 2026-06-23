import { useEffect, useState, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useEditorStore } from "../stores/editorStore";
import { listFiles, openFileInDir, joinPath, deleteFile as deleteFileUtil, saveOrder } from "../utils/fileIO";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

// ── SortableFileItem ────────────────────────────────────────────

function SortableFileItem({
  name,
  isActive,
  onOpen,
  onDelete,
}: {
  name: string;
  isActive: boolean;
  onOpen: () => void;
  onDelete: (e: React.MouseEvent) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: name });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      className={`group flex items-center justify-between px-3 py-1.5 cursor-pointer
                 text-sm transition-colors outline-none
                 focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-inset
                 ${isDragging ? "z-50" : ""}
                 ${isActive
                   ? "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300"
                   : "hover:bg-gray-100 dark:hover:bg-gray-700/50 text-gray-700 dark:text-gray-300"
                 }`}
    >
      {/* 拖拽手柄 */}
      <span
        {...listeners}
        className="mr-2 cursor-grab active:cursor-grabbing text-gray-400
                   hover:text-gray-600 dark:hover:text-gray-200 select-none
                   flex-shrink-0 touch-none"
        aria-label={`拖拽排序 ${name}`}
        title="拖拽排序"
      >
        ⠿
      </span>

      <span className="truncate flex-1">📄 {name}</span>

      <button
        onClick={onDelete}
        className="opacity-0 group-hover:opacity-100 text-gray-400
                   hover:text-red-500 text-xs ml-2"
        title="删除"
        aria-label={`删除 ${name}`}
      >
        🗑
      </button>
    </div>
  );
}

// ── Sidebar ──────────────────────────────────────────────────────

export default function Sidebar() {
  const fileOrder = useEditorStore((s) => s.fileOrder);
  const fileList = useEditorStore((s) => s.fileList);
  const workingDir = useEditorStore((s) => s.workingDir);
  const fileName = useEditorStore((s) => s.fileName);
  const sidebarOpen = useEditorStore((s) => s.sidebarOpen);
  const toggleSidebar = useEditorStore((s) => s.toggleSidebar);
  const setFileOrder = useEditorStore((s) => s.setFileOrder);
  const [newFileName, setNewFileName] = useState("");
  const [creating, setCreating] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);

  // 传感器：指针拖拽需移动 5px 才激活（防误触），键盘用 sortable 坐标
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // 目录变化时刷新文件列表
  useEffect(() => {
    if (workingDir) {
      listFiles(workingDir).catch((e) => console.error("刷新文件列表失败:", e));
    }
  }, [workingDir]);

  if (!sidebarOpen) return null;

  /** 点击打开文件 */
  async function handleOpenFile(name: string) {
    if (!workingDir) return;
    try {
      await openFileInDir(workingDir, name);
    } catch (e) {
      alert(`打开失败: ${e}`);
    }
  }

  /** 新建文件 */
  async function handleCreate() {
    const name = newFileName.trim();
    if (!name || !workingDir) return;
    const finalName = name.endsWith(".md") ? name : name + ".md";
    const path = joinPath(workingDir, finalName);
    try {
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
    const path = joinPath(workingDir, name);
    try {
      await deleteFileUtil(path);
      if (name === fileName) useEditorStore.getState().closeFile();
      await listFiles(workingDir);
    } catch (e) {
      alert(`删除失败: ${e}`);
    }
  }

  /** 拖拽开始 */
  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  }, []);

  /** 拖拽结束 → 重新排序 + 持久化 */
  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveId(null);

      if (!over || active.id === over.id) return;

      const oldIndex = fileOrder.indexOf(active.id as string);
      const newIndex = fileOrder.indexOf(over.id as string);
      if (oldIndex === -1 || newIndex === -1) return;

      const newOrder = arrayMove(fileOrder, oldIndex, newIndex);
      setFileOrder(newOrder);

      if (workingDir) {
        saveOrder(workingDir, newOrder);
      }
    },
    [fileOrder, workingDir, setFileOrder]
  );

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
                       rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100
                       outline-none focus:border-blue-400"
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
        {fileOrder.length === 0 && (
          <div className="px-3 py-4 text-xs text-gray-400 text-center">
            {workingDir ? "无 .md 文件" : "请打开文件夹"}
          </div>
        )}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveId(null)}
        >
          <SortableContext
            items={fileOrder}
            strategy={verticalListSortingStrategy}
          >
            {fileOrder.map((name) => (
              <SortableFileItem
                key={name}
                name={name}
                isActive={name === fileName}
                onOpen={() => handleOpenFile(name)}
                onDelete={(e) => handleDelete(name, e)}
              />
            ))}
          </SortableContext>

          {/* Ghost 拖拽预览 */}
          <DragOverlay dropAnimation={null}>
            {activeId ? (
              <div className="bg-white dark:bg-gray-700 shadow-lg rounded
                             border border-blue-300 dark:border-blue-600
                             px-3 py-1.5 text-sm text-gray-700 dark:text-gray-200
                             flex items-center gap-2">
                <span className="text-gray-400">⠿</span>
                <span>📄 {activeId}</span>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>
    </div>
  );
}
