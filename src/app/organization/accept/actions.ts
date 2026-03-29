"use server";

import { redirect } from "next/navigation";
import {
  getDefaultDashboardPath,
} from "@/lib/organization/access";
import { getOrganizationContextForUser } from "@/lib/organization/server";
import {
  getOrganizationInviteById,
  normalizeOrganizationEmail,
} from "@/lib/organization/invite";
import { ensureUserAndOrganizationAccess } from "@/lib/organization/service";
import { createClient, createServiceClient } from "@/lib/supabase/server";

function getExistingAccountError(message: string) {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("already been registered") ||
    normalized.includes("already registered") ||
    normalized.includes("already exists") ||
    normalized.includes("email address has already been registered")
  );
}

export async function acceptOrganizationInviteWithPassword(formData: FormData) {
  const inviteId = formData.get("inviteId") as string;
  const password = formData.get("password") as string;
  const confirmPassword = formData.get("confirmPassword") as string;

  if (!inviteId) {
    return { error: "Invite not found" };
  }

  if (!password || !confirmPassword) {
    return { error: "Password and confirmation are required" };
  }

  if (password.length < 6) {
    return { error: "Password must be at least 6 characters" };
  }

  if (password !== confirmPassword) {
    return { error: "Passwords do not match" };
  }

  const serviceSupabase = await createServiceClient();
  const invite = await getOrganizationInviteById(serviceSupabase, inviteId);

  if (!invite) {
    return { error: "Invite not found or no longer available" };
  }

  const invitedEmail = normalizeOrganizationEmail(invite.invited_email);
  if (!invitedEmail) {
    return { error: "Invite email is invalid" };
  }

  const supabase = await createClient();
  const { data: currentSession } = await supabase.auth.getUser();

  if (currentSession.user) {
    const currentEmail = normalizeOrganizationEmail(currentSession.user.email);
    if (currentEmail !== invitedEmail) {
      return {
        error: `This invite is for ${invitedEmail}. Sign out and continue with that email.`,
      };
    }
  } else {
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: invitedEmail,
      password,
    });

    if (signInError) {
      const { error: createError } = await serviceSupabase.auth.admin.createUser({
        email: invitedEmail,
        password,
        email_confirm: true,
      });

      if (createError && getExistingAccountError(createError.message)) {
        return {
          error:
            "This email already has an account. Continue with Google or use your existing password.",
        };
      }

      if (createError) {
        return { error: createError.message };
      }

      const { error: retrySignInError } = await supabase.auth.signInWithPassword({
        email: invitedEmail,
        password,
      });

      if (retrySignInError) {
        return { error: retrySignInError.message };
      }
    }
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Failed to start a session for this invite" };
  }

  if (normalizeOrganizationEmail(user.email) !== invitedEmail) {
    return {
      error: `This invite is for ${invitedEmail}. Continue with that email instead.`,
    };
  }

  await ensureUserAndOrganizationAccess(serviceSupabase, user);

  const context = await getOrganizationContextForUser(user.id);
  redirect(getDefaultDashboardPath(context.capabilities));
}
