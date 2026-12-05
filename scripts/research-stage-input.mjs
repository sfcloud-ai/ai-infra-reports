const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const SOURCE_FIELDS=new Set(['batch','operation_id','input_sha256','url','status','elapsed_seconds',
 'result_file','result_sha256','body_file','body_sha256','source_label']);

export function validStageSources(rows){
 return Array.isArray(rows)&&rows.every(row=>row&&typeof row==='object'&&!Array.isArray(row)&&
  Object.keys(row).every(field=>SOURCE_FIELDS.has(field))&&Object.hasOwn(row,'body_sha256')&&
  (hash(row.body_sha256)||row.body_sha256===null&&row.body_file==null&&!['ok','success'].includes(row.status)));
}

// Nested settled rows are projected and authenticated against the original
// results and commands at continuation. A different top-level list is never a source inventory.
export function validResearchStageSources(rows){
 return validStageSources(rows)||Array.isArray(rows)&&rows.every(row=>typeof row?.url==='string'&&
  hash(row.input_sha256)&&hash(row.raw_result?.sha256)&&
  hash(row.artifacts?.['response.body.bin']?.sha256)&&
  hash(row.settlement?.original_command?.sha256)&&row.settlement.result_sha256===row.raw_result.sha256);
}
