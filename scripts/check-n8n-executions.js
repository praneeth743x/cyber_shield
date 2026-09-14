const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.join(__dirname, '../.n8n/.n8n/database.sqlite');
const db = new sqlite3.Database(dbPath);
db.all("SELECT id, startedAt, stoppedAt, status FROM execution_entity ORDER BY id DESC LIMIT 5", (err, rows) => {
  rows.forEach(r => {
    console.log(JSON.stringify(r));
  });
});
setTimeout(() => db.close(), 1000);
