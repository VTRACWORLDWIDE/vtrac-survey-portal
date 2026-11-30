export const ENTERPRISE_PREVIEW_STORAGE_KEY = 'surveyosEnterprisePreview';

export function isEnterprisePreviewActive(session, storedValue) {
  return session?.enterprisePreview === true && storedValue === 'enabled';
}
