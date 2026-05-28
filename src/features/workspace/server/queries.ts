import "server-only";

import { createClient } from "@/lib/supabase/server";

export type WorkspaceListItem = {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
};

export async function listMyWorkspaces(): Promise<WorkspaceListItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspaces")
    .select("id, name, slug, icon")
    .order("created_at", { ascending: true });

  if (error) {
    console.error("[listMyWorkspaces]", error);
    return [];
  }
  return data ?? [];
}

export async function getWorkspaceBySlug(slug: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspaces")
    .select("id, name, slug, icon, owner_id, created_at")
    .eq("slug", slug)
    .maybeSingle();

  if (error) {
    console.error("[getWorkspaceBySlug]", error);
    return null;
  }
  return data;
}
