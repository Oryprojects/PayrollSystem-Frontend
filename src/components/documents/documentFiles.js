import api from '../../services/api';

/** What HR may give a person (the server accepts exactly these). */
export const ISSUED_TYPES = [
  { value: 'FORM_16', label: 'Form 16' },
  { value: 'SETTLEMENT_LETTER', label: 'Full and final settlement letter' },
  { value: 'RELIEVING_LETTER', label: 'Relieving letter' },
  { value: 'EXPERIENCE_LETTER', label: 'Experience letter' },
  { value: 'OTHER', label: 'Other document' },
];

export const issuedLabel = (type) => ISSUED_TYPES.find((t) => t.value === type)?.label || type;

/** Fetches a file with the signed-in token and saves it under {@code filename}. */
export async function saveFile(url, filename) {
  const res = await api.get(url, { responseType: 'blob' });
  const href = window.URL.createObjectURL(new Blob([res.data]));
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(href);
}
