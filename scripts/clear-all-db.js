const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.join(__dirname, '../.n8n/.n8n/database.sqlite');
const db = new sqlite3.Database(dbPath);
db.serialize(() => {
  db.run("DELETE FROM workflow_entity");
  db.run("DELETE FROM webhook_entity");
});
setTimeout(() => db.close(), 1000);
