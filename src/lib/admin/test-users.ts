const TEST_USER_EMAIL_PREFIX = "e2e-test-user";
const TEST_USER_EMAIL_DOMAIN = "example.com";

export const E2E_TEST_USER_SHARED_PASSWORD = "CommetaE2E!123";

export function buildTestUserEmail(index: number) {
  const suffix = String(index).padStart(3, "0");
  return `${TEST_USER_EMAIL_PREFIX}-${suffix}@${TEST_USER_EMAIL_DOMAIN}`;
}

export function buildTestUserName(index: number) {
  return `E2E Test User ${String(index).padStart(3, "0")}`;
}

export function parseTestUserIndex(email: string | null | undefined) {
  if (!email) return null;

  const normalized = email.toLowerCase();
  const match = normalized.match(
    new RegExp(
      `^${TEST_USER_EMAIL_PREFIX}-(\\d+)@${TEST_USER_EMAIL_DOMAIN.replace(".", "\\.")}$`,
    ),
  );

  if (!match) return null;

  return Number.parseInt(match[1], 10);
}

export function getNextTestUserIndex(
  users: Array<{ email: string | null | undefined }>,
) {
  return (
    users.reduce((highestIndex, user) => {
      const parsedIndex = parseTestUserIndex(user.email);
      if (parsedIndex == null || Number.isNaN(parsedIndex)) {
        return highestIndex;
      }
      return Math.max(highestIndex, parsedIndex);
    }, 0) + 1
  );
}
