"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createManagedAccount, resetManagedAccountPin } from "./actions/accounts";
import { createClient } from "../lib/supabase/client";
import type { PaymentMethod, UserRole } from "../types/database";

export type ManagedAccount = {
  id: string;
  full_name: string;
  phone: string;
  role: UserRole;
  city: string | null;
  is_active: boolean;
  created_by: string | null;
};

export type PaymentReview = {
  id: string;
  order_id: string;
  order_no: string;
  kind: "order_payment" | "commission";
  amount_fcfa: number;
  method: PaymentMethod;
  tx_ref: string | null;
  created_at: string;
};

export type AppSetting = { key: string; value: string };

const roleLabels: Record<UserRole, string> = {
  boutique: "Commerçant",
  producteur: "Fournisseur",
  livreur: "Livreur",
  relais: "Relais",
  admin: "Admin",
};

export function AccountManager({
  accounts,
  actorId,
  actorRole,
}: {
  accounts: ManagedAccount[];
  actorId: string;
  actorRole: "admin" | "relais";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const [temporaryPins, setTemporaryPins] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setMessage("");
    setTemporaryPins({});
    try {
      const result = await createManagedAccount(new FormData(form));
      if (result.error) {
        setMessage(result.error);
        setMessageIsError(true);
        return;
      }
      if (result.pin) setTemporaryPins((current) => ({ ...current, new: result.pin! }));
      setMessage("Compte créé. Remettez le PIN temporaire à la personne en privé.");
      setMessageIsError(false);
      form.reset();
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "La création du compte a échoué.");
      setMessageIsError(true);
    } finally {
      setBusy(false);
    }
  }

  async function resetPin(account: ManagedAccount) {
    setBusyId(account.id);
    setMessage("");
    try {
      const result = await resetManagedAccountPin(account.id);
      if (result.pin) setTemporaryPins((current) => ({ ...current, [account.id]: result.pin! }));
      setMessage(result.error ?? result.notice ?? "Nouveau PIN temporaire généré.");
      setMessageIsError(Boolean(result.error || result.notice));
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "La réinitialisation du PIN a échoué.");
      setMessageIsError(true);
    } finally {
      setBusyId("");
    }
  }

  async function toggleActive(account: ManagedAccount) {
    setBusyId(account.id);
    setMessage("");
    try {
      const { error } = await createClient().rpc("admin_set_user_active", {
        p_user_id: account.id,
        p_active: !account.is_active,
      });
      if (error) {
        setMessage(`Le statut du compte n’a pas changé : ${error.message}`);
        setMessageIsError(true);
        return;
      }
      setMessage("Statut du compte mis à jour.");
      setMessageIsError(false);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Le statut du compte n’a pas changé.");
      setMessageIsError(true);
    } finally {
      setBusyId("");
    }
  }

  const roleOptions: UserRole[] = actorRole === "admin"
    ? ["boutique", "producteur", "livreur", "relais"]
    : ["boutique", "producteur", "livreur"];
  const visibleAccounts = accounts.filter((account) =>
    `${account.full_name} ${account.phone}`.toLocaleLowerCase("fr").includes(search.trim().toLocaleLowerCase("fr")),
  );

  return (
    <div className="admin-tools">
      <form className="workflow-form" onSubmit={createAccount}>
        <h3>Créer un compte avec PIN temporaire</h3>
        <label htmlFor="managed-name">Nom complet</label>
        <input className="form-input" id="managed-name" name="fullName" required minLength={2} maxLength={100} />
        <label htmlFor="managed-phone">Téléphone togolais</label>
        <div className="phone-field"><span>+228</span><input id="managed-phone" name="phone" inputMode="numeric" pattern="[0-9]{8}" maxLength={8} required /></div>
        <label htmlFor="managed-city">Ville</label>
        <input className="form-input" id="managed-city" name="city" required minLength={2} maxLength={100} />
        <label htmlFor="managed-role">Activité</label>
        <select className="form-input" id="managed-role" name="role" required defaultValue="boutique">
          {roleOptions.map((role) => <option value={role} key={role}>{roleLabels[role]}</option>)}
        </select>
        {message && <p className={messageIsError ? "form-message" : "success-message"} role={messageIsError ? "alert" : "status"}>{message}</p>}
        {temporaryPins.new && <p className="temporary-pin">PIN temporaire : <strong>{temporaryPins.new}</strong></p>}
        <button className="primary-button" type="submit" disabled={busy}>{busy ? "Création…" : "Créer le compte"}</button>
      </form>

      <div className="section-heading"><h3>{actorRole === "admin" ? "Tous les comptes" : "Comptes créés par ce relais"}</h3><span className="count-pill">{visibleAccounts.length}</span></div>
      <label htmlFor="account-search">Rechercher un compte</label>
      <input className="form-input" id="account-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nom ou téléphone" />
      {visibleAccounts.length === 0 ? <p className="empty-state">Aucun compte correspondant pour le moment.</p> : (
        <div className="orders-list">
          {visibleAccounts.map((account) => (
            <article className="admin-list-card account-manager-row" key={account.id}>
              <div className="admin-person">
                <strong>{account.full_name}</strong>
                <small>{account.phone} · {roleLabels[account.role]} · {account.city ?? "Ville non renseignée"} · {account.is_active ? "Actif" : "En attente"}</small>
                {temporaryPins[account.id] && <span className="temporary-pin">PIN temporaire : <strong>{temporaryPins[account.id]}</strong></span>}
              </div>
              <div className="account-manager-actions">
                <button className="small-action" type="button" disabled={busyId === account.id} onClick={() => void resetPin(account)}>
                  {busyId === account.id ? "…" : "Réinitialiser PIN"}
                </button>
                {actorRole === "admin" && account.id !== actorId && (
                  <button className="stock-toggle" type="button" disabled={busyId === account.id} onClick={() => void toggleActive(account)}>
                    {account.is_active ? "Désactiver" : "Activer"}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function PaymentReviewList({ payments }: { payments: PaymentReview[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");

  async function review(paymentId: string, approved: boolean) {
    setBusyId(paymentId);
    setMessage("");
    try {
      const { error } = await createClient().rpc("admin_confirm_payment", {
        p_payment_id: paymentId,
        p_approved: approved,
      });
      if (error) {
        setMessage(`Le paiement n’a pas été traité : ${error.message}`);
        return;
      }
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Le paiement n’a pas été traité.");
    } finally {
      setBusyId("");
    }
  }

  if (payments.length === 0) return <p className="empty-state">Aucun paiement déclaré à vérifier.</p>;

  return (
    <div className="orders-list">
      {payments.map((payment) => (
        <article className="payment-card admin-payment-card" key={payment.id}>
          <div className="payment-details">
            <strong>{payment.kind === "commission" ? "Commission" : "Paiement de commande"} · {payment.order_no}</strong>
            <small>{payment.method.toUpperCase()} · {payment.tx_ref || "Sans référence"} · {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(payment.created_at))}</small>
          </div>
          <strong className="payment-amount">{new Intl.NumberFormat("fr-FR").format(payment.amount_fcfa)} F</strong>
          <div className="payment-actions">
            <button className="primary-button" type="button" disabled={busyId === payment.id} onClick={() => void review(payment.id, true)}>Confirmer reçu</button>
            <button className="outline-button" type="button" disabled={busyId === payment.id} onClick={() => void review(payment.id, false)}>Rejeter</button>
          </div>
        </article>
      ))}
      {message && <p className="form-message" role="alert">{message}</p>}
    </div>
  );
}

export function SettingsEditor({ settings }: { settings: AppSetting[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const valueFor = (key: string, fallback: string) => settings.find((setting) => setting.key === key)?.value ?? fallback;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const data = new FormData(event.currentTarget);
    const percent = Number(data.get("commissionPercent"));
    const relaySmall = Number(data.get("relayFeeSmall"));
    const relayLarge = Number(data.get("relayFeeLarge"));
    const graceDays = Number(data.get("graceDays"));
    if (!Number.isFinite(percent) || percent < 0 || percent > 100
      || !Number.isSafeInteger(relaySmall) || relaySmall < 0
      || !Number.isSafeInteger(relayLarge) || relayLarge < 0
      || !Number.isSafeInteger(graceDays) || graceDays < 0) {
      setMessage("Vérifiez les taux, frais et délais saisis.");
      setBusy(false);
      return;
    }

    try {
      const { error } = await createClient().from("settings").upsert([
        { key: "commission_rate", value: String(percent / 100) },
        { key: "relay_fee_small", value: String(relaySmall) },
        { key: "relay_fee_large", value: String(relayLarge) },
        { key: "commission_grace_days", value: String(graceDays) },
      ], { onConflict: "key" });
      if (error) {
        setMessage(`Les réglages n’ont pas été enregistrés : ${error.message}`);
        return;
      }
      setMessage("Réglages enregistrés.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Les réglages n’ont pas été enregistrés.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="workflow-form settings-form" onSubmit={save}>
      <label htmlFor="commission-percent">Commission (%)</label>
      <input className="form-input" id="commission-percent" name="commissionPercent" type="number" min="0" max="100" step="0.01" defaultValue={Number(valueFor("commission_rate", "0.03")) * 100} required />
      <label htmlFor="relay-small">Frais relais — petit colis (F)</label>
      <input className="form-input" id="relay-small" name="relayFeeSmall" type="number" min="0" step="1" defaultValue={valueFor("relay_fee_small", "200")} required />
      <label htmlFor="relay-large">Frais relais — gros colis (F)</label>
      <input className="form-input" id="relay-large" name="relayFeeLarge" type="number" min="0" step="1" defaultValue={valueFor("relay_fee_large", "500")} required />
      <label htmlFor="grace-days">Délai de grâce (jours)</label>
      <input className="form-input" id="grace-days" name="graceDays" type="number" min="0" step="1" defaultValue={valueFor("commission_grace_days", "7")} required />
      {message && <p className={message.startsWith("Réglages") ? "success-message" : "form-message"} role="status">{message}</p>}
      <button className="primary-button" type="submit" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer les réglages"}</button>
    </form>
  );
}
