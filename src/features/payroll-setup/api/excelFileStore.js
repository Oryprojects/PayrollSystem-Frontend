/**
 * Holds the actual Excel `File` chosen in Step 2 / Step 3 so the real API can
 * upload its bytes during sync. The wizard's reducer only persists the file
 * name/size (a File can't be serialised to localStorage), so the live File
 * object is kept here in module memory, outside the persisted wizard state.
 *
 * On a resumed draft this is null — the user is asked to re-select the file.
 */
let pendingExcelFile = null;

export function setPendingExcelFile(file) {
  pendingExcelFile = file || null;
}

export function getPendingExcelFile() {
  return pendingExcelFile;
}

export function clearPendingExcelFile() {
  pendingExcelFile = null;
}
