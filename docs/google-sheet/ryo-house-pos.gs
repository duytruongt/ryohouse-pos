// Ryo House POS -> Google Sheet
// Cách dùng:
// 1. Mở Google Sheet của quán > Tiện ích mở rộng > Apps Script, dán toàn bộ file này.
// 2. Đổi SECRET bên dưới thành mã bí mật tự đặt (khớp mã trong Cài đặt của Ryo House POS).
// 3. Triển khai > Triển khai mới > Ứng dụng web: Thực thi với tư cách Tôi, Ai có quyền truy cập: Bất kỳ ai.
// 4. Copy địa chỉ Web App (https://script.google.com/macros/s/.../exec) dán vào
//    Ryo House POS > Cài đặt > Cập nhật kho lên Google Sheet, lưu lại.
// 5. Vào màn Tồn kho bấm "Cập nhật lên Google Sheet", hoặc bật Cập nhật thời gian thực trong Cài đặt.
var SECRET = 'doi-ma-bi-mat-nay';
var SHEET_NAME = 'Ton kho';

function doPost(e) {
  var data = JSON.parse(e.postData.contents);
  if (SECRET && data.secret !== SECRET) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Sai ma bi mat' }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  var rows = [['Mã hàng', 'Sản phẩm', 'Danh mục', 'Đơn vị', 'Tồn', 'Giá vốn BQ', 'Giá trị tồn', 'Phát sinh gần nhất', 'Đang bán']];
  (data.items || []).forEach(function (i) {
    rows.push([i.sku, i.name, i.category, i.unit, i.qty, i.avgCost, i.value, i.lastMovementAt, i.active ? 'Có' : 'Không']);
  });
  sh.clearContents();
  sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  sh.getRange(1, 1, 1, rows[0].length).setFontWeight('bold');
  sh.setFrozenRows(1);
  if (data.report) {
    var bc = ss.getSheetByName('Bao cao ngay') || ss.insertSheet('Bao cao ngay');
    var r = data.report;
    var brows = [
      ['Chỉ số', 'Giá trị'],
      ['Ngày', r.date], ['Số đơn', r.orders], ['Doanh thu', r.revenue],
      ['Đã thu', r.paid], ['Lãi gộp', r.grossProfit], ['Tiền mặt', r.cash],
      ['Chuyển khoản', r.bankTransfer], ['Thẻ', r.card],
      ['Giá trị tồn kho', r.inventoryValue], ['Số mặt hàng', r.itemCount],
      ['Cập nhật lúc', data.syncedAt],
    ];
    bc.clearContents();
    bc.getRange(1, 1, brows.length, 2).setValues(brows);
    bc.getRange(1, 1, 1, 2).setFontWeight('bold');
  }
  var log = ss.getSheetByName('Nhat ky dong bo') || ss.insertSheet('Nhat ky dong bo');
  log.appendRow([new Date(), data.store || '', (data.items || []).length, data.totalValue || 0, data.version || '']);
  return ContentService.createTextOutput(JSON.stringify({ ok: true, items: (data.items || []).length }))
    .setMimeType(ContentService.MimeType.JSON);
}
