import { createClient } from '@supabase/supabase-js';
import { readFile } from 'node:fs/promises';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Définir SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans l’environnement.');
const supabase = createClient(url, key, { auth: { persistSession: false } });
const seed = JSON.parse(await readFile(new URL('../data/seed-2027.json', import.meta.url), 'utf8'));

console.log(`Import des ${seed.technicians.length} techniciens…`);
const { data: techs, error: techError } = await supabase.from('technicians').upsert(
  seed.technicians.map(({name,language,role,source_sheet,active})=>({name,language,role,source_sheet,active})),
  { onConflict: 'name' }
).select('id,name');
if (techError) throw techError;
const idByName = new Map(techs.map(t=>[t.name,t.id]));

console.log(`Import des ${seed.assignments.length} affectations…`);
const rows = seed.assignments.map(a=>({technician_id:idByName.get(a.technician_name),date:a.date,code:a.code}));
if (rows.some(r=>!r.technician_id)) throw new Error('Un technicien référencé par une affectation est introuvable.');
for (let i=0;i<rows.length;i+=400) {
  const {error}=await supabase.from('assignments').upsert(rows.slice(i,i+400),{onConflict:'technician_id,date'});
  if(error) throw error;
}
console.log(`Import des ${seed.holidays.length} jours fériés…`);
const holidays=seed.holidays.map(date=>({date,year:2027}));
const {error:holidayError}=await supabase.from('holidays').upsert(holidays,{onConflict:'date'});
if(holidayError) throw holidayError;

const rules=[{year:2027,role:'HELPDESK',min_am:2,min_pm:1},{year:2027,role:'AMG',min_am:null,min_pm:null}];
const {error:ruleError}=await supabase.from('coverage_rules').upsert(rules,{onConflict:'year,role'});
if(ruleError) throw ruleError;
console.log('Import terminé. Les règles HELPDESK reprennent les minima du classeur (2 AM / 1 PM). Les minima AMG restent à configurer.');
