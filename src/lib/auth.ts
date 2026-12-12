import crypto from 'crypto';
import { cookies } from 'next/headers';
import type { AppUser, RoleId } from './types';
import { getDemoDb } from './demo-store';
import { createAdminSupabase, isServerSupabaseConfigured } from './supabase/server';

const SESSION_COOKIE = 'celeste_session';

function getSigningSecret(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.PAYMONGO_WEBHOOK_SECRET ||
    'celeste-local-session-signing-key-org-001'
  );
}

export function signSessionToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ userId, orgId: 'ORG-001', iat: Date.now() })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): { userId: string; orgId: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  if (sig !== expected) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (parsed?.orgId !== 'ORG-001' || !parsed?.userId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: string) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, signSessionToken(userId), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<AppUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const verified = verifySessionToken(token);
  if (!verified) return null;

  if (isServerSupabaseConfigured()) {
    const admin = createAdminSupabase();
    if (admin) {
      const { data } = await admin
        .from('users')
        .select('user_id, org_id, branch_id, role_id, full_name, email, contact_no, avatar_url, must_change_password, status, created_at')
        .eq('user_id', verified.userId)
        .eq('org_id', 'ORG-001')
        .maybeSingle();

      if (!data || data.status !== 'Active') return null;
      return data as AppUser;
    }
  }

  const db = getDemoDb();
  const user = db.users.find((u) => u.user_id === verified.userId);
  if (!user || user.status !== 'Active') return null;

  const { password_hash: _pw, ...safeUser } = user;
  void _pw;
  return safeUser;
}

export async function requireRole(allowedRoles: RoleId[]): Promise<AppUser | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  if (!allowedRoles.includes(user.role_id)) return null;
  return user;
}
