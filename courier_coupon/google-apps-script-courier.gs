// Google Sheet eke: Extensions > Apps Script > me code eka paste karanna
// Deploy > New deployment > Web app
//   Execute as: Me
//   Who has access: Anyone
// Ena "Web app URL" eka script.js eke SHEET_URL ekata danna.
//
// Sheets 2k hadenawa:
//   Couriers : id | Courier | Extra cost per kg | COD extra fee | Tracking URL
//   Areas    : Area | <courier 1> | <courier 2> | ... | In Shop     (users ta penawana table eka)

function writeSheet_(name, header, rows) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clearContents();
  sh.getRange(1, 1, 1, header.length).setValues([header]);
  sh.getRange(1, 1, 1, header.length).setFontWeight('bold');
  if (rows.length) sh.getRange(2, 1, rows.length, header.length).setValues(rows);
  sh.setFrozenRows(1);
}

function doPost(e) {
  const d = JSON.parse(e.postData.contents);

  writeSheet_('Couriers',
    ['id', 'Courier', 'Extra cost per kg', 'COD extra fee', 'Tracking URL'],
    d.couriers.map(c => [c.id, c.name, c.extra_cost, c.cod_fee, c.tracking_url]));

  const header = ['Area'].concat(d.couriers.map(c => c.name)).concat(['In Shop']);
  const rows = d.districts.map(x =>
    [x.name]
      .concat(d.couriers.map(c => Number(x.prices[c.id]) || 0))
      .concat([x.in_shop ? 'Yes' : 'No']));
  writeSheet_('Areas', header, rows);

  return ContentService.createTextOutput('ok');
}

function doGet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const cSheet = ss.getSheetByName('Couriers');
  const couriers = [];
  if (cSheet && cSheet.getLastRow() > 1) {
    const v = cSheet.getDataRange().getValues();
    v.shift();
    v.forEach(r => couriers.push({ id: r[0], name: r[1], extra_cost: r[2], cod_fee: r[3], tracking_url: r[4] }));
  }

  const districts = [];
  const aSheet = ss.getSheetByName('Areas');
  if (aSheet && aSheet.getLastRow() > 1) {
    const v = aSheet.getDataRange().getValues();
    const header = v.shift();
    v.forEach(r => {
      const prices = {};
      couriers.forEach(c => {
        const col = header.indexOf(c.name);
        prices[c.id] = col > -1 ? Number(r[col]) || 0 : 0;
      });
      districts.push({
        name: r[0],
        in_shop: String(r[r.length - 1]).toLowerCase() !== 'no',
        prices: prices
      });
    });
  }

  return ContentService
    .createTextOutput(JSON.stringify({ couriers: couriers, districts: districts }))
    .setMimeType(ContentService.MimeType.JSON);
}
