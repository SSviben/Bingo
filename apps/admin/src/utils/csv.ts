const UTF8_BOM = String.fromCharCode(0xfeff);

const escapeCell = (value: string): string => {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
};

export const toCsv = (rows: string[][]): string =>
  rows.map(row => row.map(escapeCell).join(',')).join('\r\n');

export const downloadCsv = (filename: string, rows: string[][]): void => {
  const blob = new Blob([UTF8_BOM + toCsv(rows)], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};
