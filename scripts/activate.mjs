import sqlite3 from 'sqlite3';
const db = new sqlite3.Database('.n8n/database.sqlite');
db.run('UPDATE workflow_entity SET active = 1', (err) => {
  if (err) console.error(err);
  else console.log('Workflows activated via SQLite.');
});
