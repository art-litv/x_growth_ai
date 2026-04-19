import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { ensureUserAndOrganizationAccess } from "@/lib/organization/service";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Get the authenticated user
      const {
        data: { user },
      } = await supabase.auth.getUser();

      let isNewUser = false;
      if (user) {
        const serviceSupabase = await createServiceClient();
        const result = await ensureUserAndOrganizationAccess(
          serviceSupabase,
          user,
        );
        isNewUser = result.isNewUser;
      }

      const appendRegistered = (target: string) => {
        if (!isNewUser) return target;
        const separator = target.includes("?") ? "&" : "?";
        return `${target}${separator}registered=1`;
      };

      const forwardedHost = request.headers.get("x-forwarded-host");
      const isLocalEnv = process.env.NODE_ENV === "development";

      if (isLocalEnv) {
        return NextResponse.redirect(appendRegistered(`${origin}${next}`));
      } else if (forwardedHost) {
        return NextResponse.redirect(
          appendRegistered(`https://${forwardedHost}${next}`),
        );
      } else {
        return NextResponse.redirect(appendRegistered(`${origin}${next}`));
      }
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth`);
}
