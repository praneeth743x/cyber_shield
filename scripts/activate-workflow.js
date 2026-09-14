const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.join(__dirname, '../.n8n/.n8n/database.sqlite');
const db = new sqlite3.Database(dbPath);
db.run("UPDATE workflow_entity SET active = 1", (err) => {
  if (err) console.error(err);
  else console.log("Activated workflows successfully!");
});
setTimeout(() => db.close(), 1000);
