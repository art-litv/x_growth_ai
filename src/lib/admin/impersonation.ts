export const ADMIN_IMPERSONATION_RESTORE_COOKIE =
  "commeta-admin-impersonation-restore";
export const ADMIN_IMPERSONATION_META_COOKIE =
  "commeta-admin-impersonation-meta";

export type AdminImpersonationRestorePayload = {
  refreshToken: string;
  adminUserId: string;
  adminEmail: string | null;
};

export type AdminImpersonationMeta = {
  targetUserId: string;
  targetLabel: string;
  targetEmail: string;
};

export function encodeAdminImpersonationCookie(payload: unknown) {
  return encodeURIComponent(JSON.stringify(payload));
}

export function decodeAdminImpersonationCookie<T>(
  value: string | null | undefined,
): T | null {
  if (!value) {
    return null;
  }

  try {
    return JSON.parse(decodeURIComponent(value)) as T;
  } catch {
    return null;
  }
}

export function getAdminImpersonationCookieOptions({
  httpOnly,
}: {
  httpOnly: boolean;
}) {
  return {
    path: "/",
    httpOnly,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 8,
  };
}

export function clearAdminImpersonationCookieOptions({
  httpOnly,
}: {
  httpOnly: boolean;
}) {
  return {
    ...getAdminImpersonationCookieOptions({ httpOnly }),
    maxAge: 0,
  };
}

export function readAdminImpersonationMetaFromCookieString(
  cookieString: string,
): AdminImpersonationMeta | null {
  const cookie = cookieString
    .split("; ")
    .find((part) => part.startsWith(`${ADMIN_IMPERSONATION_META_COOKIE}=`));

  if (!cookie) {
    return null;
  }

  const [, value = ""] = cookie.split("=");
  return decodeAdminImpersonationCookie<AdminImpersonationMeta>(value);
}
