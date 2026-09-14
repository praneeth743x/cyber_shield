const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.join(__dirname, '../.n8n/.n8n/database.sqlite');
const db = new sqlite3.Database(dbPath);
db.all("SELECT * FROM execution_data ORDER BY executionId DESC LIMIT 1", (err, rows) => {
  if (err) console.error(err);
  if (rows && rows.length > 0) {
    const rawData = rows[0].data.toString('utf-8');
    console.log("Raw Data snippet:", rawData.substring(0, 500));
    try {
      const dataObj = JSON.parse(rawData);
      if (dataObj.resultData && dataObj.resultData.error) {
        console.log("EXECUTION ERROR:", dataObj.resultData.error);
      }
      if (dataObj.resultData && dataObj.resultData.runData) {
        console.log("Executed Nodes:", Object.keys(dataObj.resultData.runData));
      }
    } catch(e) {
      console.log("JSON Parse Error:", e);
    }
  } else {
    console.log("No data found.");
  }
});
setTimeout(() => db.close(), 1000);
