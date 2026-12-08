import test from 'node:test';
import assert from 'node:assert/strict';
import {recentReportDays} from '../src/data/recent-reports.mjs';
const day=date=>({kind:'day',date,slug:date});
const article=date=>({kind:'article',date,slug:date+'/overview',parent:date});
test('new publications move a seven-calendar-day window automatically across year boundaries',()=>{
 const pages=['2025-12-20','2025-12-26','2025-12-27','2025-12-31','2026-01-01'].flatMap(date=>[day(date),article(date)]);
 const before=structuredClone(pages);
 assert.deepEqual(recentReportDays(pages).map(p=>p.date),['2026-01-01','2025-12-31','2025-12-27','2025-12-26']);
 assert.deepEqual(recentReportDays([...pages,day('2026-01-03')]).map(p=>p.date),['2026-01-03','2026-01-01','2025-12-31']);
 assert.deepEqual(pages,before);assert.deepEqual(recentReportDays([]),[]);
});
