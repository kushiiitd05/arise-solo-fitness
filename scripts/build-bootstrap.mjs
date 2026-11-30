import {readFile,readdir,writeFile} from 'node:fs/promises';
const dir=new URL('../supabase/migrations/',import.meta.url);
const files=(await readdir(dir)).filter(n=>n.endsWith('.sql')).sort();
let sql='-- ARISE fresh Supabase database bootstrap. Generated from migrations + seed.\n-- Do not rerun on an existing schema; apply only pending migrations instead.\n\nCREATE EXTENSION IF NOT EXISTS "uuid-ossp";\n\n';
for(const file of files) sql+=`-- Source: migrations/${file}\n${await readFile(new URL(file,dir),'utf8')}\n\n`;
sql+=`-- Source: seed-shadows.sql\n${await readFile(new URL('../supabase/seed-shadows.sql',import.meta.url),'utf8')}`;
await writeFile(new URL('../supabase/APPLY_IN_SUPABASE_SQL_EDITOR.sql',import.meta.url),sql.split("\n").map(line=>line.trimEnd()).join("\n"));
console.log(`Generated fresh bootstrap from ${files.length} migrations and shadow seed.`);
