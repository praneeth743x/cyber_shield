const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.join(__dirname, '../.n8n/.n8n/database.sqlite');
const db = new sqlite3.Database(dbPath);
db.all("SELECT name, sql FROM sqlite_master WHERE type='table'", (err, rows) => {
  rows.forEach(r => {
    if (r.name.includes("execution")) {
      console.log("Table:", r.name);
      console.log("SQL:", r.sql);
    }
  });
});
setTimeout(() => db.close(), 1000);
