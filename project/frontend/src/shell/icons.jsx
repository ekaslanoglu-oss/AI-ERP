// Çizgi ikonlar (tasarım: admasol-erp; 24×24 path). Kenar menüsü ve ana sayfa ortak kullanır.
const ICONS={
 home:'M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
 sales:'M4 4h16v16H4zM8 9h8M8 13h8M8 17h5',
 plan:'M4 5h16M4 12h10M4 19h7M18 15v6M15 18h6',
 orders:'M9 4h6v3H9zM6 6h12v15H6zM9 12h6M9 16h4',
 machine:'M4 20h16M6 20V9l6-5 6 5v11M10 20v-6h4v6',
 quality:'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6zM9 12l2 2 4-4',
 ship:'M3 7h11v10H3zM14 10h4l3 3v4h-7',
 stock:'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10',
 purchase:'M6 6h15l-2 9H8zM6 6 5 3H2M9 20h.01M18 20h.01',
 report:'M4 20V10M10 20V4M16 20v-7M22 20H2',
 settings:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1',
 alert:'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6zM12 8v5M12 16h.01',
 bell:'M18 9a6 6 0 1 0-12 0c0 6-2.5 7.5-2.5 7.5h17S18 15 18 9M10 20a2.2 2.2 0 0 0 4 0',
 users:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 1 0 0-6M22 21c0-3-2-5-5-5.5',
 user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.4 3.6-7 8-7s8 2.6 8 7',
 chevron:'m9 6 6 6-6 6',
 menu:'M4 6h16M4 12h16M4 18h16',
 close:'M6 6l12 12M18 6 6 18',
 logout:'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3',
 sun:'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
 moon:'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
};
// İkon bileşeni (süs; ekran okuyucudan gizli).
export const Icon=({name,size=18,className=''})=><svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
 strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}><path d={ICONS[name]}/></svg>;
