export async function request(url, options = {}) {
  if (window.TirFinanceNative)
    return window.TirFinanceNative.request(url, options);
  return fetch(url, options);
}
export async function exportFile(filename, content) {
  if (window.TirFinanceNative) {
    await window.TirFinanceNative.exportFile(filename, content);
    return;
  }
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" }),
    url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
