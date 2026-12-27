import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => {
  const getUser = vi.fn();
  const maybeSingle = vi.fn();
  const query = { select: vi.fn(), eq: vi.fn(), maybeSingle };
  query.select.mockReturnValue(query); query.eq.mockReturnValue(query);
  const from = vi.fn(() => query);
  return { getUser, maybeSingle, from, client: { auth: { getUser }, from } };
});
vi.mock('../lib/supabase', () => ({ getSupabaseClient: () => mocks.client, getSupabaseConfigError: () => '', isSupabaseConfigured: () => true }));
import { isCurrentUserProductAdmin, PRODUCT_ADMIN_EMAIL } from './productAdmin';
describe('admin authorization', () => {
  beforeEach(() => { vi.clearAllMocks(); });
  it('rejects normal customer email before querying admin data', async () => {
    expect(await isCurrentUserProductAdmin('customer@example.com')).toBe(false);
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it('rejects an admin email argument when the server session belongs to a customer', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { email: 'customer@example.com' } }, error: null });
    expect(await isCurrentUserProductAdmin(PRODUCT_ADMIN_EMAIL)).toBe(false);
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it('requires both a verified server identity and an admin membership row', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { email: PRODUCT_ADMIN_EMAIL, is_anonymous: false } }, error: null });
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await isCurrentUserProductAdmin(PRODUCT_ADMIN_EMAIL)).toBe(false);
    mocks.maybeSingle.mockResolvedValue({ data: { email: PRODUCT_ADMIN_EMAIL }, error: null });
    expect(await isCurrentUserProductAdmin(PRODUCT_ADMIN_EMAIL)).toBe(true);
  });
});
