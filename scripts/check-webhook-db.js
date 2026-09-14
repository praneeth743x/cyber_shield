const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.join(__dirname, '../.n8n/.n8n/database.sqlite');
const db = new sqlite3.Database(dbPath);
db.all("SELECT * FROM webhook_entity", (err, rows) => {
  console.log("--- Webhooks ---", rows);
});
setTimeout(() => db.close(), 1000);
