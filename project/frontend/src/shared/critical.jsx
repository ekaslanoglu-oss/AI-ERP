// Kritik parça etiketi (K-145): yalnız dikkat çeker, işlem engellemez.
export const CriticalPart=({show})=>show?<span className="ml-2 inline-block whitespace-nowrap rounded bg-red-50 px-1.5 py-0.5 align-middle font-sans text-xs font-semibold text-red-700">Kritik parça</span>:null;
// Kritik ölçü işareti ve sıklığı: kutu işaretlenince "kaç parçada bir" alanı çıkar; boşsa sistem ayarındaki varsayılan geçerlidir.
export function KeyInput({row,disabled,fallback,onChange,label=''}) {
 return <span className="inline-flex items-center gap-1"><label className="inline-flex items-center gap-0.5 text-[11px]" title="Kritik ölçü"><input type="checkbox" checked={row.is_key} disabled={disabled} aria-label="Kritik ölçü"
   onChange={e=>onChange({is_key:e.target.checked,key_interval:''})}/>{label}</label>
  {row.is_key&&<input className="field !w-14 !px-1.5 !py-1 text-xs" inputMode="numeric" maxLength={4} value={row.key_interval??''} disabled={disabled} placeholder={fallback?String(fallback):''}
   aria-label="Kaç parçada bir ölçülür" title={'Kaç parçada bir ölçülür?'+(fallback?' Boş bırakılırsa '+fallback+'.':'')} onChange={e=>onChange({key_interval:e.target.value.replace(/\D/g,'')})}/>}</span>;
}
