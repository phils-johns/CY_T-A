"use server";

import { randomInt } from "node:crypto";
import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { createClient } from "../../lib/supabase/server";
import type { Database, UserRole } from "../../types/database";

type AccountResult = {
  error?: string;
  pin?: string;
  notice?: string;
};

const creatableRoles: UserRole[] = ["boutique", "producteur", "livreur", "relais"];

function temporaryPin() {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function internalEmail(phone: string) {
  return `${phone}@users.cytrade.app`;
}

async function getActor() {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return { error: "Votre session a expiré. Reconnectez-vous." } as const;
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (error || !profile || !profile.is_active || !["admin", "relais"].includes(profile.role)) {
    return { error: "Cette action est réservée à un administrateur ou à un relais actif." } as const;
  }

  return { profile } as const;
}

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    return { error: "La clé serveur Supabase manque dans la configuration. Contactez l’administration." } as const;
  }

  return {
    client: createSupabaseAdminClient<Database>(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    }),
  } as const;
}

export async function createManagedAccount(formData: FormData): Promise<AccountResult> {
  const actorResult = await getActor();
  if ("error" in actorResult) return actorResult;

  const fullName = String(formData.get("fullName") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();
  const phoneDigits = String(formData.get("phone") ?? "").replace(/\D/g, "");
  const phone = phoneDigits.length === 8 ? `228${phoneDigits}` : phoneDigits;
  const requestedRole = String(formData.get("role") ?? "");

  if (fullName.length < 2 || city.length < 2 || !/^228\d{8}$/.test(phone)) {
    return { error: "Vérifiez le nom, la ville et le numéro togolais à 8 chiffres." };
  }
  if (!creatableRoles.includes(requestedRole as UserRole)) {
    return { error: "Le rôle choisi n’est pas valide." };
  }

  const role = requestedRole as UserRole;
  if (actorResult.profile.role === "relais" && role === "relais") {
    return { error: "Un relais ne peut pas créer un autre compte relais." };
  }

  const adminResult = getAdminClient();
  if ("error" in adminResult) return adminResult;

  const pin = temporaryPin();
  const { data, error } = await adminResult.client.auth.admin.createUser({
    email: internalEmail(phone),
    password: pin,
    email_confirm: true,
    user_metadata: { phone, full_name: fullName, city, role: role === "relais" ? "boutique" : role },
  });

  if (error || !data.user) {
    return {
      error: error?.message.includes("already been registered")
        ? "Ce numéro possède déjà un compte."
        : error?.message ?? "La création du compte Supabase a échoué.",
    };
  }

  const { error: profileError } = await adminResult.client
    .from("profiles")
    .update({
      created_by: actorResult.profile.id,
      must_change_pin: true,
      is_active: role === "boutique" || role === "relais",
      role,
    })
    .eq("id", data.user.id);

  if (profileError) {
    const { error: cleanupError } = await adminResult.client.auth.admin.deleteUser(data.user.id);
    return {
      error: cleanupError
        ? `Le compte a été créé, mais son profil n’a pas pu être finalisé (${profileError.message}). Supprimez-le dans Supabase Auth avant de réessayer.`
        : `Le profil n’a pas pu être finalisé : ${profileError.message}`,
    };
  }

  return { pin };
}

export async function resetManagedAccountPin(userId: string): Promise<AccountResult> {
  const actorResult = await getActor();
  if ("error" in actorResult) return actorResult;
  if (!userId || userId === actorResult.profile.id) {
    return { error: "Sélectionnez un autre compte à réinitialiser." };
  }

  const adminResult = getAdminClient();
  if ("error" in adminResult) return adminResult;

  const { data: target, error: targetError } = await adminResult.client
    .from("profiles")
    .select("id, role, created_by")
    .eq("id", userId)
    .maybeSingle();

  if (targetError || !target) {
    return { error: targetError?.message ?? "Compte introuvable." };
  }
  if (target.role === "admin") {
    return { error: "Le PIN d’un administrateur ne peut pas être réinitialisé ici." };
  }
  if (actorResult.profile.role === "relais" && target.created_by !== actorResult.profile.id) {
    return { error: "Vous ne pouvez réinitialiser que les comptes que vous avez créés." };
  }

  const pin = temporaryPin();
  const { error: authError } = await adminResult.client.auth.admin.updateUserById(userId, {
    password: pin,
  });
  if (authError) return { error: `Le PIN n’a pas pu être changé : ${authError.message}` };

  const { error: profileError } = await adminResult.client
    .from("profiles")
    .update({ must_change_pin: true })
    .eq("id", userId);

  if (profileError) {
    return {
      pin,
      notice: `Le PIN temporaire est actif, mais le changement obligatoire n’a pas pu être enregistré : ${profileError.message}`,
    };
  }

  return { pin };
}
