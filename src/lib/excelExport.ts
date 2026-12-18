export type ExcelExportOptions = { sheetName?: string; headerRow?: number };

/** Real XLSX, built locally on demand. Text is never interpreted as a formula. */
export async function createExcelBuffer(rows: unknown[][], options: ExcelExportOptions = {}): Promise<Uint8Array> {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'متجر ريق';
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(options.sheetName ?? 'التقرير', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: options.headerRow ?? 1 }],
  });
  for (const values of rows) {
    sheet.addRow(values.map(value => {
      if (value === null || value === undefined) return null;
      if (typeof value === 'number') return Number.isFinite(value) ? value : 'غير متاح';
      if (typeof value === 'boolean') return value;
      return String(value);
    }));
  }
  sheet.eachRow(row => row.eachCell(cell => {
    cell.font = { name: 'Arial', size: 11 };
    cell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true };
    if (typeof cell.value === 'number') cell.numFmt = '#,##0.00';
  }));
  const header = sheet.getRow(options.headerRow ?? 1);
  header.height = 28;
  header.eachCell(cell => {
    cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF153B66' } };
  });
  sheet.columns.forEach((column, index) => { column.width = index === 1 ? 44 : 24; });
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}

export async function downloadExcelRows(rows: unknown[][], filename: string, options?: ExcelExportOptions) {
  const bytes = await createExcelBuffer(rows, options);
  const url = URL.createObjectURL(new Blob([bytes.slice().buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.replace(/(?:\.(?:csv|xlsx))?$/i, '.xlsx');
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
