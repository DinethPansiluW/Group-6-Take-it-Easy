// Google Sheet headers (row 1):
// Code | Discount Type | Discount Value | Min Order Amount | Payment Method | Created At

function doPost(e) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  const data = JSON.parse(e.postData.contents);

  sheet.appendRow([
    data.code,
    data.discountType,
    data.discountValue,
    data.minOrder,
    data.paymentMethod,
    new Date()
  ]);

  return ContentService
    .createTextOutput(JSON.stringify({ status: "success" }))
    .setMimeType(ContentService.MimeType.JSON);
}

// Returns all saved coupons so the table can load on page open
function doGet() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  const rows = sheet.getDataRange().getValues();
  rows.shift(); // remove header row

  const coupons = rows
    .filter(function (r) { return r[0] !== ""; })
    .map(function (r) {
      return {
        code: r[0],
        discountType: r[1],
        discountValue: r[2],
        minOrder: r[3],
        paymentMethod: r[4]
      };
    });

  return ContentService
    .createTextOutput(JSON.stringify(coupons))
    .setMimeType(ContentService.MimeType.JSON);
}
