export function taxProps(party,field,foreignLimit=30){
 if(party.country_code?.toUpperCase()!=='TR')return {...field,maxLength:foreignLimit};
 const size=party.kind==='company'?10:11;
 return {...field,maxLength:size,inputMode:'numeric',pattern:'[0-9]{'+size+'}',
  onChange(event){
   const value=event.target.value;
   if(/^[0-9]*$/.test(value)&&value.length<=size || value.length<field.value?.length)field.onChange(event);
  },
  onPaste(event){
   const el=event.currentTarget;
   const value=el.value.slice(0,el.selectionStart)+event.clipboardData.getData('text')+el.value.slice(el.selectionEnd);
   if(/^[0-9]*$/.test(value)&&value.length<=size)return;
   event.preventDefault();
   el.setCustomValidity('En fazla '+size+' rakam girin.');
   el.reportValidity();
   el.setCustomValidity('');
  }};
}
