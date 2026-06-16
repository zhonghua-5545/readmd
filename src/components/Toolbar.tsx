export default function Toolbar() {
  async function handleExportPDF() {
    window.print();
  }

  return (
    <div className="fixed bottom-4 right-4 flex gap-2 z-50">
      <button
        onClick={handleExportPDF}
        className="px-3 py-2 bg-blue-500 text-white text-sm rounded-lg shadow-lg
                   hover:bg-blue-600 transition-colors"
        title="导出 PDF"
      >
        🖨️ 导出 PDF
      </button>
    </div>
  );
}
