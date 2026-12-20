// Paste this entire file into your Google Sheet:
// Extensions -> Apps Script -> Code.gs -> Save
// Then click: Deploy -> New deployment -> Web app
//   - Execute as: Me
//   - Who has access: Anyone
// Copy the Web App URL and paste it into GOOGLE_SHEET_URL in script.js

const SHEET_NAME = 'Votes';

const CAR_LABELS = {
  'victoris-vxi': {
    name: 'Victoris VXi',
    price: '₹14.2 Lakhs (with alloy wheels)',
  },
  'grand-vitara-cng': {
    name: 'Delta CNG Grand Vitara',
    price: '₹14.5 Lakhs (with alloy wheels)',
  },
  'e-vitara': {
    name: 'e Vitara',
    price: '₹15.5 Lakhs',
  },
};

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(['Name', 'Car', 'CarId', 'Price', 'Timestamp']);
    sheet.getRange(1, 1, 1, 5).setFontWeight('bold');
  }
  return sheet;
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  try {
    const sheet = getOrCreateSheet();
    const values = sheet.getDataRange().getValues();
    const votes = [];

    // Skip header row (index 0)
    for (let i = 1; i < values.length; i++) {
      const row = values[i];
      if (!row[0] || !row[2]) continue;
      votes.push({
        name: String(row[0]),
        carName: String(row[1]),
        carId: String(row[2]),
        price: String(row[3] || ''),
        timestamp: row[4] ? new Date(row[4]).toISOString() : new Date().toISOString(),
      });
    }

    return jsonResponse({ ok: true, votes });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const body = JSON.parse(e.postData.contents || '{}');

    if (body.action === 'reset') {
      const sheet = getOrCreateSheet();
      const lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        sheet.deleteRows(2, lastRow - 1);
      }
      return jsonResponse({ ok: true, reset: true });
    }

    const name = String(body.name || '').trim();
    const carId = String(body.carId || '').trim();
    const car = CAR_LABELS[carId];

    if (!name || !car) {
      return jsonResponse({ ok: false, error: 'Valid name and carId are required.' });
    }

    const sheet = getOrCreateSheet();
    const values = sheet.getDataRange().getValues();
    const timestamp = new Date().toISOString();
    const normalizedName = name.toLowerCase();

    // If the same person already voted, update their row instead of duplicating
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0] || '').trim().toLowerCase() === normalizedName) {
        const previousCar = String(values[i][1] || '');
        sheet.getRange(i + 1, 1, 1, 5).setValues([
          [name, car.name, carId, car.price, timestamp],
        ]);
        return jsonResponse({
          ok: true,
          updated: true,
          previousCar,
          vote: { name, carName: car.name, carId, price: car.price, timestamp },
        });
      }
    }

    sheet.appendRow([name, car.name, carId, car.price, timestamp]);
    return jsonResponse({
      ok: true,
      updated: false,
      vote: { name, carName: car.name, carId, price: car.price, timestamp },
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}
