import { describe, expect, it } from 'vitest';
import { isEnterprisePreviewActive } from './previewAccess.js';

describe('enterprise preview access', () => {
  it('requires both server entitlement and explicit opt-in', () => {
    expect(isEnterprisePreviewActive({ enterprisePreview: true }, 'enabled')).toBe(true);
    expect(isEnterprisePreviewActive({ enterprisePreview: false }, 'enabled')).toBe(false);
    expect(isEnterprisePreviewActive({ enterprisePreview: true }, 'unknown')).toBe(false);
    expect(isEnterprisePreviewActive(null, 'enabled')).toBe(false);
  });
});
