import {Icon} from '../../shell/icons.jsx';

// Yalnız bu modülde kullanılan çizgi ikonları; ana ERP ikonları değiştirilmez.
const paths={
 clock:'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
 server:'M4 4h16v6H4zM4 14h16v6H4zM7 7h.01M7 17h.01M11 7h6M11 17h6',
 life:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM5.6 5.6l3.6 3.6m5.6 5.6 3.6 3.6m0-12.8-3.6 3.6m-5.6 5.6-3.6 3.6',
 help:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9.1 9a3 3 0 1 1 5.9 1c0 2-3 2-3 4m0 3h.01',
 refresh:'M20 7v5h-5M4 17v-5h5M5.2 8a8 8 0 0 1 13-2L20 9M4 15l1.8 3a8 8 0 0 0 13-2',
 plus:'M12 5v14M5 12h14',
 arrow:'M5 12h14m-6-6 6 6-6 6',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
};
export function CenterIcon({name,size=19,className=''}){return paths[name]?<svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}><path d={paths[name]}/></svg>:<Icon name={name} size={size} className={className}/>;}
export function Tone({tone='neutral',children}){return <span className="bc-tone" data-tone={tone}><span className="bc-dot" aria-hidden="true"/>{children}</span>;}
export function CenterHeading({id,title,description,children}){return <div className="bc-section-heading"><div className="min-w-0"><h3 id={'bc-title-'+id} tabIndex={-1} className="font-display text-2xl font-semibold">{title}</h3>{description&&<p className="bc-muted mt-1 text-sm">{description}</p>}</div>{children}</div>;}
export function CenterLink({onClick,children,icon='arrow',className=''}){return <button type="button" onClick={onClick} className={'bc-link '+className}>{children}<CenterIcon name={icon} size={16}/></button>;}
export function CenterSection({id,active,children}){return <section id={'bc-section-'+id} className="bc-section" hidden={active!==id} aria-labelledby={'bc-title-'+id}>{children}</section>;}
export function Information({title,children,tone='neutral'}){return <div className="bc-information" data-tone={tone}><CenterIcon name={tone==='warn'||tone==='bad'?'alert':'help'} size={21}/><div className="min-w-0"><p className="font-semibold">{title}</p><div className="bc-muted mt-1 text-sm leading-relaxed">{children}</div></div></div>;}
