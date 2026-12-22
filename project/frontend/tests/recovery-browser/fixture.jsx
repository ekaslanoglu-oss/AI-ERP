import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import '../../src/index.css';import '../../src/features/backups/backup-center.css';import RecoveryPanel from '../../src/features/backups/RecoveryPanel.jsx';import BackupPage from '../../src/features/backups/BackupPage.jsx';
const params=new URLSearchParams(location.search), dark=params.has('dark'), deny=params.has('deny');
const user={id:'fixture-admin',roles:deny?[]:['system_admin'],permissions:['backups.recovery.execute']};
const items=[{name:'daily-12345678-1234-4234-8234-123456789012.erp',at:'2026-12-22T07:00:00Z',bytes:556930}];
function Full(){const [section,setSection]=useState('archives');return <BackupPage user={user} section={section} setSection={setSection} onSessionExpired={()=>{}}/>;}
createRoot(document.getElementById('root')).render(<main className={dark?'theme-dark':'theme-light'} style={{padding:16,background:'var(--app-bg)',minHeight:'100vh',color:'var(--text)'}}><div style={{maxWidth:1100,margin:'auto'}} className="backup-center"><div className="bc-card bc-content-card"><h2 className="font-display text-2xl">Veri Kurtarma Sihirbazı</h2>{params.has('full')?<Full/>:<RecoveryPanel items={items} user={user} onSessionExpired={()=>{}}/>}</div></div></main>);
