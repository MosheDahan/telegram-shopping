import { db } from './db.js'

await db.query(`
  CREATE TABLE IF NOT EXISTS items (
    id SERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    name TEXT NOT NULL,
    qty INTEGER DEFAULT 1,
    bought BOOLEAN DEFAULT false
  )
`)

console.log('הטבלה items מוכנה ✅')
await db.end()