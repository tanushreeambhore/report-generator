# Plant LPG Daily Reporting and Monitoring Dashboard

This project is a browser-based daily reporting dashboard for LPG plant operations. Operators can enter stock, tanker movement, cylinder dispatch, bullet tank readings, and remarks from one screen.

## Files

- `index.html` - dashboard layout and data-entry form
- `styles.css` - responsive dashboard styling
- `app.js` - calculations, local storage, CSV export, and Google Sheets sync hook

## How To Run

Open `index.html` in a browser.

## Station Login

The information page now opens after station login. First-time users should register a station name and password in the browser. After registration, use the same station name and password to login.

Station login details are stored in the browser using `localStorage`.

The app currently stores submitted reports in the browser using `localStorage` and can export a CSV file that opens directly in Microsoft Excel.

## Google Sheets Integration

To enable automatic Google Sheets storage:

1. Create a Google Sheet for daily LPG reports.
2. Open Extensions > Apps Script.
3. Add a `doPost(e)` script that appends the submitted JSON fields to the sheet.
4. Deploy the script as a web app.
5. Copy the web app URL into `GOOGLE_SCRIPT_URL` in `app.js`.

Example Apps Script:

```javascript
const SHEET_NAME = "Daily Reports";

function doPost(e) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  const data = JSON.parse(e.postData.contents);

  sheet.appendRow([
    data.submittedAt,
    data.reportDate,
    data.plantName,
    data.operatorName,
    data.shift,
    data.openingStock,
    data.receipt,
    data.dispatch,
    data.physicalStock,
    data.calculatedStock,
    data.variance,
    data.bullet1,
    data.bullet2,
    data.bullet3,
    data.tankersReceived,
    data.tankersUnloaded,
    data.tankersPending,
    data.avgUnloadingHours,
    data.domesticCylinders,
    data.commercialCylinders,
    data.bulkCustomers,
    data.totalTrips,
    data.remarks
  ]);

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
```

## Excel Synchronization

Microsoft Excel can consume the exported CSV, or the Google Sheet can be connected to Excel through Power Query using the published sheet URL.
