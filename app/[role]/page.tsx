import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { SignOutButton } from "../sign-out-button";
import { createClient } from "../../lib/supabase/server";
import type { OrderStatus, UserRole } from "../../types/database";

const roleTitles: Record<UserRole, string> = {
  boutique: "Espace commerçant",
  producteur: "Espace fournisseur",
  livreur: "Espace livreur",
  relais: "Espace relais",
  admin: "Tableau de bord admin",
};

const rolePaths: Record<UserRole, string> = {
  boutique: "/boutique",
  producteur: "/producteur",
  livreur: "/livreur",
  relais: "/relais",
  admin: "/admin",
};

const orderStatusLabels: Record<OrderStatus, string> = {
  pending: "En attente",
  accepted: "Acceptée",
  in_delivery: "En livraison",
  delivered: "Livrée",
  paid: "Payée",
  cancelled: "Annulée",
};

function isUserRole(value: string): value is UserRole {
  return value in rolePaths;
}

function statusClass(status: OrderStatus) {
  if (status === "delivered" || status === "paid") return "status-green";
  if (status === "cancelled") return "status-gray";
  return "status-orange";
}

function formatFcfa(amount: number) {
  return `${new Intl.NumberFormat("fr-FR").format(amount)} F`;
}

export default async function RoleDashboard({
  params,
}: {
  params: Promise<{ role: string }>;
}) {
  const { role: requestedRole } = await params;
  if (!isUserRole(requestedRole)) notFound();

  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError && authError.name !== "AuthSessionMissingError") {
    return <main className="dashboard-error">Connexion à Supabase impossible. Réessayez.</main>;
  }
  if (!authData.user) redirect("/");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, role, city, is_active, must_change_pin")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (profileError) {
    return (
      <main className="dashboard-error">
        <h1>Profil indisponible</h1>
        <p>Vérifiez que le script SQL Supabase a été exécuté et que les politiques RLS sont actives.</p>
        <SignOutButton />
      </main>
    );
  }
  if (!profile || !isUserRole(profile.role)) redirect("/");
  if (profile.role !== requestedRole) redirect(rolePaths[profile.role]);

  if (!profile.is_active && profile.role !== "boutique") {
    return (
      <main className="dashboard">
        <header className="topbar">
          <Image className="topbar-logo" src="/logo-cy-trade-africa.svg" alt="CY-TRADE AFRICA" width={2354} height={307} />
          <SignOutButton />
        </header>
        <section className="dashboard-content">
          <div className="role-notice">
            Votre compte attend la validation de l’administration. Votre espace sera activé après vérification.
          </div>
          <h1>Bonjour, {profile.full_name}</h1>
          <p>{roleTitles[profile.role]} · {profile.city ?? "Ville non renseignée"}</p>
        </section>
      </main>
    );
  }

  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select("id, order_no, status, total_fcfa, commission_fcfa, commission_status, delivery_city, created_at")
    .order("created_at", { ascending: false })
    .limit(10);

  let stockItems: { id: string; name: string; quantity: number; unit: string; is_available: boolean }[] = [];
  let stockError = "";
  if (profile.role === "producteur") {
    const result = await supabase
      .from("stock_items")
      .select("id, name, quantity, unit, is_available")
      .eq("producer_id", authData.user.id)
      .order("created_at", { ascending: false })
      .limit(10);
    stockItems = result.data ?? [];
    if (result.error) stockError = "Le stock n’a pas pu être chargé.";
  }

  let deliveries: { id: string; status: string; order_id: string }[] = [];
  let availableDeliveries: { id: string; status: string; order_id: string }[] = [];
  let availableOrders: OrderRow[] = [];
  let deliveryError = "";
  if (profile.role === "livreur") {
    const [assignedResult, availableResult] = await Promise.all([
      supabase
      .from("deliveries")
      .select("id, status, order_id")
      .eq("livreur_id", authData.user.id)
      .order("accepted_at", { ascending: false })
      .limit(10),
      supabase
        .from("deliveries")
        .select("id, status, order_id")
        .eq("status", "open")
        .is("livreur_id", null)
        .limit(10),
    ]);
    deliveries = assignedResult.data ?? [];
    availableDeliveries = availableResult.data ?? [];
    if (assignedResult.error || availableResult.error) {
      deliveryError = "Les courses n’ont pas pu être chargées.";
    }

    if (availableDeliveries.length > 0) {
      const result = await supabase
        .from("orders")
        .select("id, order_no, status, total_fcfa, commission_fcfa, commission_status, delivery_city, created_at")
        .in("id", availableDeliveries.map((delivery) => delivery.order_id));
      availableOrders = result.data ?? [];
      if (result.error) deliveryError = "Les détails des courses disponibles n’ont pas pu être chargés.";
    }
  }

  let adminSummary: {
    total_orders: number;
    orders_in_progress: number;
    commissions_due: number;
    accounts_to_validate: number;
    payments_to_review: number;
  } | null = null;
  let adminError = "";
  if (profile.role === "admin") {
    const result = await supabase.rpc("admin_dashboard_summary");
    adminSummary = result.data?.[0] ?? null;
    if (result.error) adminError = "Le résumé admin n’a pas pu être chargé. Vérifiez le script SQL Supabase.";
  }

  const orderRows = orders ?? [];
  const openOrders = orderRows.filter((order) => order.status === "pending").length;
  const dueCommission = orderRows.reduce(
    (total, order) => order.commission_status === "due" ? total + (order.commission_fcfa ?? 0) : total,
    0,
  );

  return (
    <main className="dashboard">
      <header className="topbar">
        <Image className="topbar-logo" src="/logo-cy-trade-africa.svg" alt="CY-TRADE AFRICA" width={2354} height={307} />
        <SignOutButton />
      </header>

      <div className="dashboard-content">
        <div className="greeting-row">
          <span className="date">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date())}</span>
          <h1>Bonjour, {profile.full_name} 👋</h1>
          <p>{roleTitles[profile.role]} · {profile.city ?? "Ville non renseignée"}</p>
        </div>

        {profile.must_change_pin && (
          <div className="role-notice">Vous devez changer votre PIN temporaire avant d’utiliser votre compte.</div>
        )}
        {ordersError && (
          <p className="form-message" role="alert">
            Impossible de charger les commandes. Vérifiez le schéma SQL et les règles RLS.
          </p>
        )}
        {adminError && <p className="form-message" role="alert">{adminError}</p>}
        {stockError && <p className="form-message" role="alert">{stockError}</p>}
        {deliveryError && <p className="form-message" role="alert">{deliveryError}</p>}

        {profile.role === "admin" ? (
          <>
            <section className="admin-stats" aria-label="Chiffres clés">
              <article className="stat-card"><span className="stat-icon">↗</span><small>Commandes au total</small><strong>{adminSummary?.total_orders ?? "—"}</strong><span className="stat-note">{adminSummary?.orders_in_progress ?? "—"} en cours</span></article>
              <article className="stat-card"><span className="stat-icon">F</span><small>Commissions dues</small><strong>{adminSummary ? formatFcfa(adminSummary.commissions_due) : "—"}</strong><span className="stat-note">Calculé par la base</span></article>
              <article className="stat-card"><span className="stat-icon">✓</span><small>Comptes à valider</small><strong>{adminSummary?.accounts_to_validate ?? "—"}</strong><span className="stat-note">Producteurs et livreurs</span></article>
              <article className="stat-card"><span className="stat-icon">!</span><small>Paiements à vérifier</small><strong>{adminSummary?.payments_to_review ?? "—"}</strong><span className="stat-note">Déclarations reçues</span></article>
            </section>
            <OrdersList orders={orderRows} />
          </>
        ) : profile.role === "producteur" ? (
          <>
            <div className="commission-reminder">
              <div><small>Commission à régler</small><strong>{formatFcfa(dueCommission)}</strong></div>
            </div>
            <section className="section-block">
              <div className="section-heading"><h2>Demandes ouvertes</h2><span className="count-pill">{openOrders}</span></div>
              <OrdersList orders={orderRows.filter((order) => order.status === "pending")} compact />
            </section>
            <section className="section-block">
              <div className="section-heading"><h2>Mon stock</h2></div>
              {stockItems.length === 0 ? <p className="empty-state">Aucun produit en stock pour le moment.</p> : (
                <div className="orders-list">
                  {stockItems.map((item) => (
                    <article className="stock-item" key={item.id}>
                      <span className="stock-symbol">{item.name.slice(0, 1).toUpperCase()}</span>
                      <div className="stock-details"><strong>{item.name}</strong><small>{item.quantity} {item.unit} · {item.is_available ? "Disponible" : "Indisponible"}</small></div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : profile.role === "livreur" ? (
          <>
            <div className="driver-summary">
            <div className="driver-summary-card"><span className="summary-icon">↗</span><div><small>Mes courses actives</small><strong>{deliveries.length}</strong></div></div>
            <div className="driver-summary-card"><span className="summary-icon summary-icon-light">F</span><div><small>Courses disponibles</small><strong>{availableDeliveries.length}</strong></div></div>
            </div>
            <section className="section-block">
              <div className="section-heading"><h2>Mes courses</h2></div>
              {deliveryError ? <p className="form-message">{deliveryError}</p> : deliveries.length === 0 ? (
                <p className="empty-state">Aucune course acceptée pour le moment.</p>
              ) : (
                <div className="orders-list">
                  {deliveries.map((delivery) => (
                    <article className="compact-order" key={delivery.id}>
                      <div className="product-mark">↗</div>
                      <div className="compact-info"><strong>Course en cours</strong><span>{delivery.status.replaceAll("_", " ")}</span></div>
                      <span className="status-badge status-orange">Suivi</span>
                    </article>
                  ))}
                </div>
              )}
            </section>
            <section className="section-block">
              <div className="section-heading"><h2>Courses disponibles</h2></div>
              <OrdersList orders={availableOrders} compact />
            </section>
          </>
        ) : (
          <OrdersList orders={orderRows} />
        )}
      </div>
    </main>
  );
}

type OrderRow = {
  id: string;
  order_no: string;
  status: OrderStatus;
  total_fcfa: number | null;
  commission_fcfa: number | null;
  commission_status: string;
  delivery_city: string;
  created_at: string;
};

function OrdersList({ orders, compact = false }: { orders: OrderRow[]; compact?: boolean }) {
  return (
    <section className="section-block">
      <div className="section-heading"><h2>{compact ? "Demandes disponibles" : "Commandes récentes"}</h2></div>
      {orders.length === 0 ? (
        <p className="empty-state">Aucune commande pour le moment.</p>
      ) : (
        <div className="orders-list">
          {orders.map((order) => (
            <article className="compact-order" key={order.id}>
              <div className="product-mark">C</div>
              <div className="compact-info">
                <strong>{order.order_no}</strong>
                <span>{order.delivery_city} · {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(order.created_at))}</span>
              </div>
              <div className="compact-status">
                <strong>{order.total_fcfa === null ? "Prix à définir" : formatFcfa(order.total_fcfa)}</strong>
                <span className={`status-badge ${statusClass(order.status)}`}>{orderStatusLabels[order.status]}</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
