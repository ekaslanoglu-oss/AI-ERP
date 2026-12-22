// Ekran görünürlüğü (K-126). Backend denetiminin yerine geçmez.
export const canReadDowntime=user=>user.permissions.includes('mes.downtime.read');
export const canCorrectDowntime=user=>user.permissions.includes('mes.downtime.correct');
export const canReadOee=user=>user.permissions.includes('mes.oee.read');
