const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, '../.n8n/.n8n/database.sqlite');
const db = new sqlite3.Database(dbPath);

db.all("SELECT * FROM webhook_entity", (err, rows) => {
  if (err) console.error("Err", err);
  console.log("--- Webhooks ---", rows);
  db.close();
});
