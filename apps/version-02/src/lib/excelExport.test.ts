import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { createExcelBuffer } from './excelExport';

describe('Excel report download', () => {
  it('writes a real RTL XLSX with numeric amounts and Arabic text', async () => {
    const bytes = await createExcelBuffer([['المنتج','الربح'],['مياه اختبار',123.45],['تكلفة ناقصة',null]], { sheetName: 'العمولة' });
    expect(Array.from(bytes.slice(0, 2))).toEqual([80,75]);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes as never);
    const sheet = workbook.getWorksheet('العمولة')!;
    expect(sheet.getCell('A2').value).toBe('مياه اختبار');
    expect(sheet.getCell('B2').value).toBe(123.45);
    expect(sheet.getCell('B3').value).toBeNull();
    expect(sheet.views[0].rightToLeft).toBe(true);
  });
  it('keeps untrusted formula-like names as text and never turns missing values into zero', async () => {
    const bytes = await createExcelBuffer([['الاسم','القيمة'],['=HYPERLINK("https://example.invalid")',null],['+1+1',Infinity]]);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes as never);
    const sheet = workbook.worksheets[0];
    expect(sheet.getCell('A2').value).toBe('=HYPERLINK("https://example.invalid")');
    expect(sheet.getCell('A2').type).toBe(ExcelJS.ValueType.String);
    expect(sheet.getCell('B2').value).toBeNull();
    expect(sheet.getCell('B3').value).toBe('غير متاح');
  });
});
