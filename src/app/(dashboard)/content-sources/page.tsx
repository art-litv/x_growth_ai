import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOrganizationContextForUser } from "@/lib/organization/server";
import { getDefaultContentSourcesPath } from "@/lib/organization/access";

export default async function ContentSourcesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const context = await getOrganizationContextForUser(user.id);
  redirect(getDefaultContentSourcesPath(context.capabilities));
}
