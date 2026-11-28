import { context, query, privateWrite } from './hosted-demo-env.mjs';
import { resolve } from 'node:path';
const log = console.log; console.log = () => {};
const ctx = context([]); console.log = log;
const rows = query(ctx, `SELECT 'tables' kind,jsonb_agg(t) value FROM (SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename) t
UNION ALL SELECT 'departments',jsonb_agg(t) FROM (SELECT id,name FROM public.departments ORDER BY name) t
UNION ALL SELECT 'service_types',jsonb_agg(t) FROM (SELECT key,name FROM public.service_types ORDER BY key) t
UNION ALL SELECT 'buckets',coalesce(jsonb_agg(t),'[]') FROM (SELECT id,name,public FROM storage.buckets ORDER BY id) t
UNION ALL SELECT 'columns',jsonb_agg(t) FROM (SELECT table_name,column_name,data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position) t
UNION ALL SELECT 'foreign_keys',jsonb_agg(t) FROM (SELECT conrelid::regclass::text tab,pg_get_constraintdef(oid) def FROM pg_constraint WHERE contype='f' AND connamespace='public'::regnamespace) t;`, 'inventory');
privateWrite(resolve(ctx.dir,'inventory.json'),rows);
console.log(JSON.stringify({dir:ctx.dir,inventory:rows.filter(r=>r.kind!=='columns')}));
