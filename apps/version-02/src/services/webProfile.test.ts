import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const result = vi.fn();
  const query: any = {};
  for (const method of ['select', 'eq', 'upsert']) query[method] = vi.fn(() => query);
  query.maybeSingle = result;
  query.single = result;
  const user = { id: 'customer-1', email: 'customer@example.com', is_anonymous: false, user_metadata: {} as any };
  const getUser = vi.fn();
  const updateUser = vi.fn();
  return { result, user, getUser, updateUser, client: { from: vi.fn(() => query), auth: { getUser, updateUser } } };
});
vi.mock('../lib/supabase', () => ({ getSupabaseClient: () => mocks.client, getSupabaseConfigError: () => '', isSupabaseConfigured: () => true }));
import { loadUserProfile, upsertUserProfile } from './webAccount';

describe('saved customer account profile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user.user_metadata = {};
    mocks.result.mockResolvedValue({ data: null, error: { code: 'PGRST205' } });
    mocks.getUser.mockImplementation(async () => ({ data: { user: mocks.user }, error: null }));
    mocks.updateUser.mockImplementation(async ({ data }) => {
      mocks.user.user_metadata = { ...mocks.user.user_metadata, ...data };
      return { error: null };
    });
  });
  const input = { userId: 'customer-1', email: 'customer@example.com', fullName: 'أحمد', phone: '0500000000', defaultAddress: 'الرياض', defaultLat: null, defaultLng: null, locale: 'ar' as const };

  it('saves and reloads details from the signed-in account when profiles is absent', async () => {
    mocks.user.user_metadata = { unrelated: 'preserved' };
    const saved = await upsertUserProfile(input);
    expect(saved).toMatchObject({ fullName: 'أحمد', phone: input.phone, email: input.email, defaultAddress: input.defaultAddress, defaultLat: null, defaultLng: null });
    expect(await loadUserProfile(input.userId)).toEqual(saved);
    expect(mocks.user.user_metadata.unrelated).toBe('preserved');
  });
  it('does not use the fallback to bypass permission errors', async () => {
    const error = { code: '42501', message: 'permission denied' };
    mocks.result.mockResolvedValue({ data: null, error });
    await expect(upsertUserProfile(input)).rejects.toEqual(error);
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });
  it('rejects saving details for a different account', async () => {
    await expect(upsertUserProfile({ ...input, userId: 'another-user' })).rejects.toThrow('Account session');
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });
});
