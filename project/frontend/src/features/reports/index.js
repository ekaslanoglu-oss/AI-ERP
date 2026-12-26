// Raporlar (K-137): menüde her rapor ayrı ekrandır ('report:<anahtar>').
export { default as ReportPage } from './pages/report.page.jsx';
export { REPORTS } from './definitions.js';
export const canReadReports=user=>user.permissions.includes('reports.standard.read');
