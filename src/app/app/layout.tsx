import { redirect } from "next/navigation";

import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { createClient } from "@/lib/supabase/server";
import { listMyWorkspaces } from "@/features/workspace/server/queries";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, avatar_url, email")
    .eq("id", user.id)
    .maybeSingle();

  const workspaces = await listMyWorkspaces();

  return (
    <div className="flex h-svh">
      <Sidebar workspaces={workspaces} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={{
            email: profile?.email ?? user.email ?? "",
            displayName: profile?.display_name ?? null,
            avatarUrl: profile?.avatar_url ?? null,
          }}
        />
        <main className="flex-1 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
