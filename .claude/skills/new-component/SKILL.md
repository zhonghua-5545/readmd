---
name: new-component
description: 基于项目模式快速搭建新的 React 组件（Zustand + Tailwind + TypeScript）
disable-model-invocation: false
---

# new-component

基于 readmd 项目现有模式快速搭建新 React 组件。

## 用法

用户调用：`/new-component <ComponentName>`

## 模板

### 组件文件 `src/components/<ComponentName>.tsx`

```tsx
import { useEditorStore } from "../stores/editorStore";

export default function <ComponentName>() {
  // 从 Zustand store 订阅需要的状态
  const theme = useEditorStore((s) => s.theme);

  return (
    <div className="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      {/* 组件内容 */}
    </div>
  );
}
```

### 生成规则

1. **文件名**：PascalCase，如 `StatusBar.tsx`
2. **Zustand 订阅**：按需从 `editorStore` 选择字段，使用 selector 模式 `(s) => s.field`
3. **非响应式访问**：在事件处理器/回调中使用 `useEditorStore.getState()` 而非 hook
4. **样式**：使用 Tailwind 原子类，暗色模式加 `dark:` 前缀
5. **类型**：Props 接口内联定义（如 `{ className?: string }`）
6. **导出**：`export default function`
7. **文件操作**：导入 `src/utils/fileIO.ts` 中的函数，不使用已废弃的 `src/hooks/useFileIO.ts`

### 如需集成到 App.tsx 布局

在 `src/App.tsx` 中添加导入和渲染。
