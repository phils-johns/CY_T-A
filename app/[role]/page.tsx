import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import {
  AccountManager,
  PaymentReviewList,
  SettingsEditor,
  type AppSetting,
  type ManagedAccount,
  type PaymentReview,
} from "../admin-tools";
import { AccountSecurityForm } from "../account-security-form";
import { ValidateAccountButton } from "../validate-account-button";
import { SignOutButton } from "../sign-out-button";
import { CreateOrderForm, OrderList, StockManager, type WorkflowOrder } from "../order-workflows";
import { createClient } from "../../lib/supabase/server";
import type { UserRole } from "../../types/database";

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

function isUserRole(value: string): value is UserRole {
  return value in rolePaths;
}

function formatFcfa(amount: number) {
  return `${new Intl.NumberFormat("fr-FR").format(amount)} F`;
}

function DashboardHeader({ name, role, city }: { name: string; role: UserRole; city: string | null }) {
  return (
    <div className="greeting-row">
      <span className="date">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date())}</span>
      <h1>Bonjour, {name}</h1>
      <p>{roleTitles[role]} · {city ?? "Ville non renseignée"}</p>
    </div>
  );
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
    return (
      <main className="dashboard-error">
        <Image src="/logo-cy-business.png" alt="CY-BUSINESS" width={240} height={62} />
        <p>Connexion à Supabase impossible. Réessayez.</p>
      </main>
    );
  }
  if (!authData.user) redirect("/cy-trade");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, role, city, is_active, must_change_pin")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (profileError) {
    return (
      <main className="dashboard-error">
        <Image src="/logo-cy-business.png" alt="CY-BUSINESS" width={240} height={62} />
        <h1>Profil indisponible</h1>
        <p>Vérifiez que le script SQL Supabase a été exécuté et que les politiques RLS sont actives.</p>
        <SignOutButton />
      </main>
    );
  }
  if (!profile || !isUserRole(profile.role)) redirect("/cy-trade");
  if (profile.role !== requestedRole) redirect(rolePaths[profile.role]);

  if (profile.must_change_pin) {
    return (
      <main className="dashboard">
        <header className="topbar">
          <div className="topbar-brand">
            <Image src="/logo-cy-business.png" alt="CY-BUSINESS" width={360} height={92} />
            <Image className="topbar-logo" src="/logo-cy-trade-africa.svg" alt="CY-TRADE AFRICA" width={2354} height={307} />
          </div>
          <SignOutButton />
        </header>
        <section className="dashboard-content">
          <h1>Changez votre PIN temporaire</h1>
          <p>Choisissez un nouveau code à 6 chiffres pour sécuriser votre compte.</p>
          <AccountSecurityForm />
        </section>
      </main>
    );
  }

  if (!profile.is_active && profile.role !== "boutique") {
    return (
      <main className="dashboard">
        <header className="topbar">
          <div className="topbar-brand">
            <Image src="/logo-cy-business.png" alt="CY-BUSINESS" width={360} height={92} />
            <Image className="topbar-logo" src="/logo-cy-trade-africa.svg" alt="CY-TRADE AFRICA" width={2354} height={307} />
          </div>
          <SignOutButton />
        </header>
        <section className="dashboard-content">
          <div className="role-notice">Votre compte attend la validation de l’administration. Votre espace sera activé après vérification.</div>
          <DashboardHeader name={profile.full_name} role={profile.role} city={profile.city} />
        </section>
      </main>
    );
  }

  const ordersResult = await supabase
    .from("orders")
    .select("id, order_no, status, total_fcfa, commission_fcfa, commission_status, delivery_city, notes, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  const orderIds = (ordersResult.data ?? []).map((order) => order.id);
  const [itemsResult, deliveriesResult] = orderIds.length > 0
    ? await Promise.all([
      supabase.from("order_items").select("id, order_id, product_name, quantity, unit").in("order_id", orderIds),
      supabase.from("deliveries").select("id, order_id, status, livreur_id").in("order_id", orderIds),
    ])
    : [{ data: [], error: null }, { data: [], error: null }];

  const orderItems = itemsResult.data ?? [];
  const deliveries = deliveriesResult.data ?? [];
  const orders: WorkflowOrder[] = (ordersResult.data ?? []).map((order) => ({
    ...order,
    items: orderItems.filter((item) => item.order_id === order.id).map(({ product_name, quantity, unit }) => ({ product_name, quantity, unit })),
    delivery: deliveries.find((delivery) => delivery.order_id === order.id) ?? null,
  }));
  const ordersError = ordersResult.error?.message ?? itemsResult.error?.message ?? deliveriesResult.error?.message ?? "";

  let stockItems: {
    id: string;
    name: string;
    quantity: number;
    unit: string;
    unit_price_fcfa: number | null;
    is_available: boolean;
  }[] = [];
  let stockError = "";
  if (profile.role === "producteur") {
    const result = await supabase
      .from("stock_items")
      .select("id, name, quantity, unit, unit_price_fcfa, is_available")
      .eq("producer_id", authData.user.id)
      .order("created_at", { ascending: false })
      .limit(50);
    stockItems = result.data ?? [];
    if (result.error) stockError = result.error.message;
  }

  let accounts: ManagedAccount[] = [];
  let pendingAccounts: ManagedAccount[] = [];
  let accountError = "";
  let boutiques: { id: string; full_name: string; city: string | null }[] = [];
  let payments: PaymentReview[] = [];
  let adminSettings: AppSetting[] = [];
  let adminSummary: {
    total_orders: number;
    orders_in_progress: number;
    commissions_due: number;
    accounts_to_validate: number;
    payments_to_review: number;
  } | null = null;
  let adminError = "";

  if (profile.role === "admin") {
    const [summaryResult, profilesResult, paymentsResult, settingsResult] = await Promise.all([
      supabase.rpc("admin_dashboard_summary"),
      supabase.from("profiles").select("id, full_name, phone, role, city, is_active, created_by").order("created_at", { ascending: false }).limit(200),
      supabase.from("payments").select("id, order_id, kind, amount_fcfa, method, tx_ref, created_at").eq("status", "declared").order("created_at", { ascending: true }).limit(100),
      supabase.from("settings").select("key, value").order("key"),
    ]);

    adminSummary = summaryResult.data?.[0] ?? null;
    if (summaryResult.error) adminError = summaryResult.error.message;
    if (profilesResult.error) accountError = profilesResult.error.message;
    accounts = (profilesResult.data ?? []) as ManagedAccount[];
    pendingAccounts = accounts.filter((account) => !account.is_active && ["producteur", "livreur"].includes(account.role));
    adminSettings = settingsResult.data ?? [];

    if (paymentsResult.error) {
      adminError = paymentsResult.error.message;
    } else {
      const paymentRows = paymentsResult.data ?? [];
      const missingOrderIds = [...new Set(paymentRows.map((payment) => payment.order_id))]
        .filter((orderId) => !orders.some((order) => order.id === orderId));
      const missingOrdersResult = missingOrderIds.length > 0
        ? await supabase.from("orders").select("id, order_no").in("id", missingOrderIds)
        : { data: [], error: null };
      if (missingOrdersResult.error) adminError = missingOrdersResult.error.message;
      const orderNumbers = new Map([
        ...orders.map((order) => [order.id, order.order_no] as const),
        ...(missingOrdersResult.data ?? []).map((order) => [order.id, order.order_no] as const),
      ]);
      payments = paymentRows.map((payment) => ({
        ...payment,
        order_no: orderNumbers.get(payment.order_id) ?? "Commande",
      }));
    }
  } else if (profile.role === "relais") {
    const [profilesResult, boutiquesResult] = await Promise.all([
      supabase.from("profiles").select("id, full_name, phone, role, city, is_active, created_by").eq("created_by", authData.user.id).order("created_at", { ascending: false }).limit(100),
      supabase.from("profiles").select("id, full_name, city").eq("created_by", authData.user.id).eq("role", "boutique").eq("is_active", true).order("full_name"),
    ]);
    if (profilesResult.error) accountError = profilesResult.error.message;
    if (boutiquesResult.error) accountError = boutiquesResult.error.message;
    accounts = (profilesResult.data ?? []) as ManagedAccount[];
    boutiques = boutiquesResult.data ?? [];
  }

  const dueCommission = orders.reduce(
    (total, order) => order.commission_status === "due" ? total + (order.commission_fcfa ?? 0) : total,
    0,
  );
  const producerRequests = orders.filter((order) => order.status === "pending");
  const producerHistory = orders.filter((order) => order.status !== "pending");
  const driverCourses = orders.filter((order) => order.delivery?.livreur_id === authData.user.id);
  const availableCourses = orders.filter((order) => order.delivery?.status === "open" && !order.delivery.livreur_id);

  return (
    <main className="dashboard">
      <header className="topbar">
        <div className="topbar-brand">
          <Image src="/logo-cy-business.png" alt="CY-BUSINESS" width={360} height={92} />
          <Image className="topbar-logo" src="/logo-cy-trade-africa.svg" alt="CY-TRADE AFRICA" width={2354} height={307} />
        </div>
        <SignOutButton />
      </header>

      <div className="dashboard-content">
        <DashboardHeader name={profile.full_name} role={profile.role} city={profile.city} />
        {ordersError && <p className="form-message" role="alert">Les commandes et leurs détails n’ont pas pu être chargés : {ordersError}</p>}
        {accountError && <p className="form-message" role="alert">Les comptes n’ont pas pu être chargés : {accountError}</p>}
        {stockError && <p className="form-message" role="alert">Le stock n’a pas pu être chargé : {stockError}</p>}

        {profile.role === "admin" ? (
          <>
            <section className="admin-stats" aria-label="Chiffres clés">
              <article className="stat-card"><span className="stat-icon">↗</span><small>Commandes au total</small><strong>{adminSummary?.total_orders ?? "—"}</strong><span className="stat-note">{adminSummary?.orders_in_progress ?? "—"} en cours</span></article>
              <article className="stat-card"><span className="stat-icon">F</span><small>Commissions dues</small><strong>{adminSummary ? formatFcfa(adminSummary.commissions_due) : "—"}</strong><span className="stat-note">Calculé par la base</span></article>
              <article className="stat-card"><span className="stat-icon">✓</span><small>Comptes à valider</small><strong>{adminSummary?.accounts_to_validate ?? "—"}</strong><span className="stat-note">Fournisseurs, livreurs et relais</span></article>
              <article className="stat-card"><span className="stat-icon">!</span><small>Paiements à vérifier</small><strong>{adminSummary?.payments_to_review ?? "—"}</strong><span className="stat-note">Déclarations reçues</span></article>
            </section>
            {adminError && <p className="form-message" role="alert">Une partie des données admin n’a pas pu être chargée : {adminError}</p>}
            <section className="section-block">
              <div className="section-heading"><h2>Comptes en attente de validation</h2><span className="count-pill">{pendingAccounts.length}</span></div>
              {pendingAccounts.length === 0 ? <p className="empty-state">Aucun compte à valider pour le moment.</p> : pendingAccounts.map((account) => (
                <article className="admin-list-card" key={account.id}>
                  <span className="avatar avatar-producer" aria-hidden="true">{account.full_name.slice(0, 1).toUpperCase()}</span>
                  <div className="admin-person"><strong>{account.full_name}</strong><small>{account.phone} · {account.role} · {account.city ?? "Ville non renseignée"}</small></div>
                  <ValidateAccountButton userId={account.id} />
                </article>
              ))}
            </section>
            <section className="section-block"><div className="section-heading"><h2>Commandes</h2></div><OrderList orders={orders} role="admin" /></section>
            <section className="section-block"><div className="section-heading"><h2>Paiements à vérifier</h2></div><PaymentReviewList payments={payments} /></section>
            <section className="section-block">
              <div className="section-heading"><h2>Utilisateurs</h2></div>
              <AccountManager accounts={accounts} actorId={authData.user.id} actorRole="admin" />
            </section>
            <section className="section-block">
              <div className="section-heading"><h2>Réglages de la plateforme</h2></div>
              <SettingsEditor settings={adminSettings} />
            </section>
            <section className="section-block">
              <div className="section-heading"><h2>CY-rent</h2></div>
              <a className="rent-admin-dashboard-link" href="/cy-rent/admin">Gérer les annonces de logements ↗</a>
            </section>
          </>
        ) : profile.role === "boutique" ? (
          <>
            <section className="section-block">
              <div className="section-heading"><h2>Nouvelle demande</h2></div>
              <CreateOrderForm userId={authData.user.id} defaultCity={profile.city ?? ""} boutiques={[]} isRelay={false} />
            </section>
            <section className="section-block"><div className="section-heading"><h2>Mes commandes</h2></div><OrderList orders={orders} role="boutique" /></section>
          </>
        ) : profile.role === "producteur" ? (
          <>
            <div className="commission-reminder">
              <div><small>Commission à régler</small><strong>{formatFcfa(dueCommission)}</strong></div>
            </div>
            <section className="section-block"><div className="section-heading"><h2>Demandes ouvertes</h2><span className="count-pill">{producerRequests.length}</span></div><OrderList orders={producerRequests} role="producteur" compact /></section>
            <section className="section-block"><div className="section-heading"><h2>Mes commandes</h2></div><OrderList orders={producerHistory} role="producteur" /></section>
            <section className="section-block">
              <div className="section-heading"><h2>Mon stock</h2></div>
              <StockManager items={stockItems} />
            </section>
          </>
        ) : profile.role === "livreur" ? (
          <>
            <div className="driver-summary">
              <div className="driver-summary-card"><span className="summary-icon">↗</span><div><small>Mes courses</small><strong>{driverCourses.length}</strong></div></div>
              <div className="driver-summary-card"><span className="summary-icon summary-icon-light">F</span><div><small>Courses disponibles</small><strong>{availableCourses.length}</strong></div></div>
            </div>
            <section className="section-block"><div className="section-heading"><h2>Courses disponibles dans votre zone</h2></div><OrderList orders={availableCourses} role="livreur" compact /></section>
            <section className="section-block"><div className="section-heading"><h2>Mes courses</h2></div><OrderList orders={driverCourses} role="livreur" /></section>
          </>
        ) : (
          <>
            <section className="section-block">
              <div className="section-heading"><h2>Saisir une demande pour une boutique</h2></div>
              <CreateOrderForm userId={authData.user.id} defaultCity={profile.city ?? ""} boutiques={boutiques} isRelay />
            </section>
            <section className="section-block"><div className="section-heading"><h2>Commandes saisies</h2></div><OrderList orders={orders} role="relais" /></section>
            <section className="section-block">
              <div className="section-heading"><h2>Comptes des boutiques</h2></div>
              <AccountManager accounts={accounts} actorId={authData.user.id} actorRole="relais" />
            </section>
          </>
        )}
      </div>
    </main>
  );
}
