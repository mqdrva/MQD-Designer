// Share only semantically identical slots with identical source and current text.
// Different service lines and intentionally different front/back copy stay separate.
export function groupedTemplateFields(fields){
 const groups=new Map();
 for(const field of fields){
  const label=String(field.label).trim().toLowerCase();
  const eligible=field.role==='logo'||field.role==='text';
  const key=eligible?JSON.stringify([field.role,label,field.sampleText||'',field.role==='text'?field.value:'']):field.layerId;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(field);
 }
 return [...groups.values()];
}
