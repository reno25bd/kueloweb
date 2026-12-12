/**
 * KUELO - Integrasi checkout website ke Google Spreadsheet.
 * Terhubung ke spreadsheet KUELO berdasarkan ID yang diberikan pemilik.
 * Pasang kode ini melalui Ekstensi > Apps Script pada spreadsheet tujuan,
 * lalu deploy sebagai Web App.
 */
const SPREADSHEET_ID = '18OJBLbUDk4uuF8RkwZH_SkOCDrhZK_jAbnQ4c54Yc9c';
const SHEET_NAME = 'Data Pesanan';
const HEADERS = [
  'Waktu Pesanan',
  'ID Pesanan',
  'Nama Pelanggan',
  'Nomor WhatsApp',
  'Alamat Pengiriman',
  'Daftar Produk',
  'Total Jumlah (pcs)',
  'Total Harga (Rp)',
  'Catatan Pesanan',
  'Status Pesanan',
  'Status Pembayaran'
];

function doGet() {
  return ContentService
    .createTextOutput('KUELO order endpoint aktif.')
    .setMimeType(ContentService.MimeType.TEXT);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const rawPayload = e && e.parameter && e.parameter.payload;
    if (!rawPayload) throw new Error('Data pesanan tidak ditemukan.');

    const order = JSON.parse(rawPayload);
    if (!order.orderId || !order.customer || !Array.isArray(order.items) || order.items.length === 0) {
      throw new Error('Format data pesanan tidak valid.');
    }

    const customer = order.customer;
    if (!customer.name || !customer.phone || !customer.address) {
      throw new Error('Nama, nomor WhatsApp, dan alamat wajib diisi.');
    }

    const itemNames = [];
    let totalQuantity = 0;
    let calculatedTotal = 0;

    order.items.forEach(function(item) {
      const quantity = Number(item.quantity);
      const price = Number(item.price);
      if (!item.name || !Number.isFinite(quantity) || quantity < 50 || !Number.isFinite(price) || price < 0) {
        throw new Error('Data produk tidak valid atau jumlah kurang dari 50 pcs.');
      }
      totalQuantity += quantity;
      calculatedTotal += quantity * price;
      itemNames.push(item.name + ' x ' + quantity + ' pcs');
    });

    lock.waitLock(10000);
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    let sheet = spreadsheet.getSheetByName(SHEET_NAME);
    if (!sheet) {
      sheet = spreadsheet.getSheetByName('Pesanan') || spreadsheet.getSheets()[0];
      if (!sheet) sheet = spreadsheet.insertSheet(SHEET_NAME);
      if (sheet.getLastRow() === 0) sheet.setName(SHEET_NAME);
    }

    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, HEADERS.length)
        .setFontWeight('bold')
        .setBackground('#6F9875')
        .setFontColor('#FFFFFF');
    }

    // Satu baris untuk satu transaksi; seluruh produk dirangkum di kolom Daftar Produk.
    sheet.appendRow([
      new Date(order.createdAt || new Date()),
      String(order.orderId),
      String(customer.name),
      String(customer.phone),
      String(customer.address),
      itemNames.join('; '),
      totalQuantity,
      Number(order.total) || calculatedTotal,
      String(customer.notes || ''),
      'Menunggu Konfirmasi',
      'Belum Dibayar'
    ]);

    const lastRow = sheet.getLastRow();
    sheet.getRange(lastRow, 1).setNumberFormat('dd/mm/yyyy hh:mm:ss');
    sheet.getRange(lastRow, 8).setNumberFormat('"Rp" #,##0');

    return jsonResponse({ success: true, orderId: order.orderId });
  } catch (error) {
    return jsonResponse({ success: false, error: error.message });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
