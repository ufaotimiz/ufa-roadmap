"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Nome é obrigatório")
  .max(64, "Nome muito longo");

function slugify(input: string) {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function randomSuffix(len = 4) {
  return Math.random()
    .toString(36)
    .replace(/[^a-z0-9]/g, "")
    .slice(0, len);
}

export type WorkspaceActionState = { error?: string } | null;

export async function createWorkspace(
  _: WorkspaceActionState,
  formData: FormData,
): Promise<WorkspaceActionState> {
  const parsed = nameSchema.safeParse(formData.get("name"));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Nome inválido" };
  }
  const name = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  let createdSlug: string | null = null;
  for (let attempt = 0; attempt < 5 && !createdSlug; attempt++) {
    const slug = `${slugify(name)}-${randomSuffix()}`;
    const { data, error } = await supabase
      .from("workspaces")
      .insert({ name, slug, owner_id: user.id })
      .select("id, slug")
      .single();

    if (!error && data) {
      const { error: memberError } = await supabase
        .from("workspace_members")
        .insert({ workspace_id: data.id, user_id: user.id, role: "owner" });
      if (memberError) {
        return { error: memberError.message };
      }
      createdSlug = data.slug;
      break;
    }

    // 23505 = unique_violation (slug colisão). Outras falhas: parar.
    if (error && (error as { code?: string }).code !== "23505") {
      return { error: error.message };
    }
  }

  if (!createdSlug) {
    return { error: "Não foi possível gerar um slug único. Tente outro nome." };
  }

  revalidatePath("/app", "layout");
  redirect(`/app/${createdSlug}`);
}

export async function renameWorkspace(workspaceId: string, name: string) {
  const parsed = nameSchema.safeParse(name);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Nome inválido" };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("workspaces")
    .update({ name: parsed.data })
    .eq("id", workspaceId);
  if (error) return { error: error.message };

  revalidatePath("/app", "layout");
  return null;
}

export async function deleteWorkspace(workspaceId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("workspaces")
    .delete()
    .eq("id", workspaceId);
  if (error) return { error: error.message };

  revalidatePath("/app", "layout");
  return null;
}
