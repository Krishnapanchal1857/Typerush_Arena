// Account deletion. The user proves identity with their signed auth token.
import { verifyUser } from './stats.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function deleteAccount(pool, token) {
  if (!pool) return { status: 501, body: { error: 'not-configured' } };
  if (typeof token !== 'string' || !token || token.length > 4000) {
    return { status: 401, body: { error: 'unauthorized' } };
  }
  const id = await verifyUser(token);
  if (!id || !UUID.test(id)) return { status: 401, body: { error: 'unauthorized' } };
  await pool.query('delete from public.users where id = $1', [id]);
  return { status: 200, body: { deleted: true } };
}
