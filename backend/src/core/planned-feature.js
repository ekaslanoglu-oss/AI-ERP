export class PlannedFeatureError extends Error {
  constructor(message = 'Bu özellik henüz uygulanmadı') {
    super(message); this.name = 'PlannedFeatureError';
    this.code = 'FEATURE_NOT_IMPLEMENTED'; this.status = 501;
  }
}
