/**
 * Dirty Dozen Security Rule Verification Spec for Opus SalesPro V9.5
 * Validates that every unauthorized, spoofed, oversized, or cross-tenant
 * operation against /users/{userId}/** returns PERMISSION_DENIED.
 */
export const dirtyDozenCases = [
  { name: '01_unauthenticated_read', path: 'users/userA/customers/c_1', op: 'get', auth: null, expect: 'PERMISSION_DENIED' },
  { name: '02_unverified_email_create', path: 'users/userA/customers/c_1', op: 'create', auth: { uid: 'userA', email_verified: false }, expect: 'PERMISSION_DENIED' },
  { name: '03_cross_tenant_read', path: 'users/userA/customers/c_1', op: 'get', auth: { uid: 'userB', email_verified: true }, expect: 'PERMISSION_DENIED' },
  { name: '04_cross_tenant_list', path: 'users/userA/proofs', op: 'list', auth: { uid: 'userB', email_verified: true }, expect: 'PERMISSION_DENIED' },
  { name: '05_ownerId_spoof', path: 'users/userA/customers/c_1', op: 'create', data: { id: 'c_1', ownerId: 'userB' }, expect: 'PERMISSION_DENIED' },
  { name: '06_shadow_field_injection', path: 'users/userA', op: 'create', data: { uid: 'userA', isAdmin: true }, expect: 'PERMISSION_DENIED' },
  { name: '07_id_poisoning', path: 'users/userA/customers/bad$id', op: 'create', expect: 'PERMISSION_DENIED' },
  { name: '08_timestamp_spoof', path: 'users/userA/expenses/e_1', op: 'create', data: { updatedAt: '2020-01-01T00:00:00Z' }, expect: 'PERMISSION_DENIED' },
  { name: '09_immutable_ownerId_mutation', path: 'users/userA/customers/c_1', op: 'update', data: { ownerId: 'userB' }, expect: 'PERMISSION_DENIED' },
  { name: '10_oversized_notes_payload', path: 'users/userA/proofs/p_1', op: 'create', data: { notes: 'x'.repeat(2500) }, expect: 'PERMISSION_DENIED' },
  { name: '11_invalid_status_enum', path: 'users/userA/customers/c_1', op: 'create', data: { status: 'Hacked' }, expect: 'PERMISSION_DENIED' },
  { name: '12_catch_all_deny', path: 'globalSecrets/admin', op: 'get', auth: { uid: 'userA', email_verified: true }, expect: 'PERMISSION_DENIED' }
];
