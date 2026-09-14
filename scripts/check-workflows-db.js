const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.join(__dirname, '../.n8n/.n8n/database.sqlite');
const db = new sqlite3.Database(dbPath);
db.all("SELECT * FROM workflow_entity", (err, rows) => {
  rows.forEach(r => {
    console.log("DB ID:", r.id, "Name:", r.name, "Active:", r.active);
  });
});
setTimeout(() => db.close(), 1000);
