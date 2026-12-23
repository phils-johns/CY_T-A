import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "../../../lib/supabase/server";
import { RentListingsManager } from "../admin-form";

export const metadata: Metadata = {
  title: "Gestion CY-rent",
  robots: { index: false, follow: false },
};

export default async function CyRentAdminPage() {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError && authError.name !== "AuthSessionMissingError") {
    return (
      <main className="rent-admin">
        <section className="rent-admin-panel" role="alert">
          <h1>Connexion indisponible</h1>
          <p>Impossible de vérifier votre session. Réessayez.</p>
          <Link href="/cy-rent">Retour à CY-rent</Link>
        </section>
      </main>
    );
  }
  if (!authData.user) redirect("/cy-trade");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (profileError) {
    return (
      <main className="rent-admin">
        <section className="rent-admin-panel" role="alert">
          <h1>Profil indisponible</h1>
          <p>Impossible de vérifier les droits du compte. Réessayez ou contactez l’administration.</p>
          <Link href="/cy-rent">Retour à CY-rent</Link>
        </section>
      </main>
    );
  }
  if (!profile || profile.role !== "admin" || !profile.is_active) {
    return (
      <main className="rent-admin">
        <section className="rent-admin-panel">
          <h1>Accès réservé</h1>
          <p>Connectez-vous avec un compte administrateur CY-TRADE actif pour gérer les annonces.</p>
          <Link href="/cy-rent">Retour à CY-rent</Link>
        </section>
      </main>
    );
  }

  const { data: listings, error: listingsError } = await supabase
    .from("cy_rent_listings")
    .select("*")
    .order("created_at", { ascending: false });

  return (
    <main className="rent-admin">
      <header className="rent-admin-header">
        <Link className="rent-wordmark" href="/cy-rent" aria-label="Retour à CY-rent">CY<span>-rent</span><i>.</i></Link>
        <Link className="rent-admin-public-link" href="/cy-rent">Voir le site <span aria-hidden="true">↗</span></Link>
      </header>
      <section className="rent-admin-intro">
        <span className="rent-overline">Espace administration</span>
        <h1>Gérer les logements</h1>
        <p>Ajoutez des annonces et elles apparaîtront sur le site CY-rent avec un bouton de contact WhatsApp.</p>
      </section>
      {listingsError ? (
        <section className="rent-admin-panel" role="alert">
          <h2>Les annonces n’ont pas pu être chargées</h2>
          <p>Vérifiez que le script <code>supabase/cy_rent.sql</code> a été appliqué et que Supabase est accessible.</p>
        </section>
      ) : (
        <RentListingsManager listings={listings ?? []} />
      )}
    </main>
  );
}
