"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "../lib/supabase/client";
import type { OrderStatus, PaymentMethod, UserRole } from "../types/database";

type OrderItem = { product_name: string; quantity: number; unit: string };
type Delivery = {
  id: string;
  status: "open" | "accepted" | "picked_up" | "delivered";
  livreur_id: string | null;
};

export type WorkflowOrder = {
  id: string;
  order_no: string;
  status: OrderStatus;
  total_fcfa: number | null;
  commission_fcfa: number | null;
  commission_status: "none" | "due" | "declared" | "settled";
  delivery_city: string;
  notes: string | null;
  created_at: string;
  items: OrderItem[];
  delivery: Delivery | null;
};

type BoutiqueOption = { id: string; full_name: string; city: string | null };
type StockItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  unit_price_fcfa: number | null;
  is_available: boolean;
};

const statusLabels: Record<OrderStatus, string> = {
  pending: "En attente",
  accepted: "Acceptée",
  in_delivery: "En livraison",
  delivered: "Livrée",
  paid: "Payée",
  cancelled: "Annulée",
};

function formatFcfa(amount: number | null) {
  return amount === null ? "Prix à définir" : `${new Intl.NumberFormat("fr-FR").format(amount)} F`;
}

export function CreateOrderForm({
  userId,
  defaultCity,
  boutiques,
  isRelay,
}: {
  userId: string;
  defaultCity: string;
  boutiques: BoutiqueOption[];
  isRelay: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState([{ product_name: "", quantity: "1", unit: "kg" }]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function updateItem(index: number, field: keyof (typeof items)[number], value: string) {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setMessage("");

    const formData = new FormData(event.currentTarget);
    const selectedBoutique = isRelay ? String(formData.get("boutique") ?? "") : userId;
    const orderItems = items.map((item) => ({
      product_name: item.product_name.trim(),
      quantity: Number(item.quantity),
      unit: item.unit.trim() || "kg",
    }));

    if (!selectedBoutique || orderItems.some((item) => !item.product_name || !Number.isFinite(item.quantity) || item.quantity <= 0)) {
      setMessage("Renseignez une boutique et des produits avec des quantités valides.");
      setBusy(false);
      return;
    }

    try {
      const { error } = await createClient().rpc("create_order", {
        p_boutique_id: selectedBoutique,
        p_delivery_city: String(formData.get("city") ?? "").trim(),
        p_notes: String(formData.get("notes") ?? "").trim() || null,
        p_items: orderItems,
      });

      if (error) {
        setMessage(`La demande n’a pas pu être créée : ${error.message}`);
        return;
      }

      form.reset();
      setItems([{ product_name: "", quantity: "1", unit: "kg" }]);
      setMessage("Demande envoyée aux producteurs.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "La demande n’a pas pu être créée.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="workflow-form" onSubmit={submit}>
      {isRelay && (
        <>
          <label htmlFor="order-boutique">Boutique</label>
          <select className="form-input" id="order-boutique" name="boutique" required defaultValue="">
            <option value="" disabled>Choisir une boutique</option>
            {boutiques.map((boutique) => <option key={boutique.id} value={boutique.id}>{boutique.full_name} · {boutique.city ?? "Ville non renseignée"}</option>)}
          </select>
          {boutiques.length === 0 && <p className="empty-state">Créez d’abord un compte boutique avec ce relais.</p>}
        </>
      )}
      <label htmlFor="delivery-city">Ville de livraison</label>
      <input className="form-input" id="delivery-city" name="city" required minLength={2} defaultValue={defaultCity} />
      <div className="workflow-items">
        {items.map((item, index) => (
          <div className="workflow-item-row" key={index}>
            <input className="form-input" aria-label={`Produit ${index + 1}`} placeholder="Produit" maxLength={100} value={item.product_name} onChange={(event) => updateItem(index, "product_name", event.target.value)} required />
            <input className="form-input" aria-label={`Quantité ${index + 1}`} type="number" min="0.01" step="any" value={item.quantity} onChange={(event) => updateItem(index, "quantity", event.target.value)} required />
            <input className="form-input" aria-label={`Unité ${index + 1}`} maxLength={20} value={item.unit} onChange={(event) => updateItem(index, "unit", event.target.value)} required />
            {items.length > 1 && <button className="outline-button" type="button" aria-label={`Supprimer le produit ${index + 1}`} onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>×</button>}
          </div>
        ))}
      </div>
      <button className="outline-button" type="button" onClick={() => setItems((current) => [...current, { product_name: "", quantity: "1", unit: "kg" }])} disabled={items.length >= 30}>Ajouter un produit</button>
      <label htmlFor="order-notes">Précisions (facultatif)</label>
      <textarea className="form-input workflow-notes" id="order-notes" name="notes" rows={3} maxLength={1000} />
      {message && <p className={message.startsWith("Demande") ? "success-message" : "form-message"} role="status">{message}</p>}
      <button className="primary-button" type="submit" disabled={busy || (isRelay && boutiques.length === 0)}>{busy ? "Envoi…" : "Envoyer la demande"}</button>
    </form>
  );
}

export function OrderList({
  orders,
  role,
  compact = false,
}: {
  orders: WorkflowOrder[];
  role: UserRole;
  compact?: boolean;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState("");
  const [messageByOrder, setMessageByOrder] = useState<Record<string, string>>({});
  const [totalByOrder, setTotalByOrder] = useState<Record<string, string>>({});
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("tmoney");
  const [referenceByOrder, setReferenceByOrder] = useState<Record<string, string>>({});

  async function runAction(order: WorkflowOrder, action: "accept" | "cancel" | "pickup" | "deliver" | "received" | "confirm" | "commission") {
    setBusyId(order.id);
    setMessageByOrder((current) => ({ ...current, [order.id]: "" }));
    const supabase = createClient();
    let error: { message: string } | null = null;

    try {
      if (action === "accept") {
        if (role === "livreur" && order.delivery) {
          ({ error } = await supabase.rpc("accept_delivery", { p_delivery_id: order.delivery.id }));
        } else {
          const total = Number(totalByOrder[order.id]);
          if (!Number.isSafeInteger(total) || total <= 0) {
            setMessageByOrder((current) => ({ ...current, [order.id]: "Entrez un prix total valide en FCFA." }));
            return;
          }
          ({ error } = await supabase.rpc("accept_order", { p_order_id: order.id, p_total_fcfa: total }));
        }
      } else if (action === "cancel") {
        ({ error } = await supabase.rpc("cancel_order", { p_order_id: order.id }));
      } else if (action === "pickup" || action === "deliver") {
        if (!order.delivery) {
          setMessageByOrder((current) => ({ ...current, [order.id]: "La course associée est introuvable." }));
          return;
        }
        ({ error } = await supabase.rpc("set_delivery_status", {
          p_delivery_id: order.delivery.id,
          p_status: action === "pickup" ? "picked_up" : "delivered",
        }));
      } else if (action === "confirm") {
        ({ error } = await supabase.rpc("confirm_order_payment", { p_order_id: order.id }));
      } else if (action === "received") {
        ({ error } = await supabase.rpc("confirm_delivery_received", { p_order_id: order.id }));
      } else if (action === "commission") {
        ({ error } = await supabase.rpc("report_commission", {
          p_order_id: order.id,
          p_method: paymentMethod,
          p_tx_ref: referenceByOrder[order.id]?.trim() || null,
        }));
      }

      if (error) {
        const errorMessage = error.message;
        setMessageByOrder((current) => ({ ...current, [order.id]: errorMessage }));
        return;
      }
      router.refresh();
    } catch (error) {
      setMessageByOrder((current) => ({
        ...current,
        [order.id]: error instanceof Error ? error.message : "L’action n’a pas pu être effectuée.",
      }));
    } finally {
      setBusyId("");
    }
  }

  if (orders.length === 0) {
    return <p className="empty-state">{role === "producteur" ? "Aucune demande disponible pour le moment." : "Aucune commande pour le moment."}</p>;
  }

  return (
    <div className="orders-list">
      {orders.map((order) => {
        const availableDelivery = role === "livreur" && order.delivery?.status === "open" && !order.delivery.livreur_id;
        const assignedDelivery = role === "livreur" && order.delivery?.livreur_id !== null && order.delivery?.livreur_id !== undefined;
        const canCancel = (role === "boutique" || role === "relais")
          && ["pending", "accepted"].includes(order.status)
          && (!order.delivery || (order.delivery.status === "open" && !order.delivery.livreur_id));
        const canAcceptOrder = role === "producteur" && order.status === "pending";
        const canConfirmPaid = role === "producteur" && order.status === "delivered";
        const canConfirmDelivery = role === "boutique" && order.status === "in_delivery";
        const canReportCommission = role === "producteur" && order.status === "paid" && order.commission_status === "due";
        const canPickup = assignedDelivery && order.delivery?.status === "accepted";
        const canDeliver = assignedDelivery && order.delivery?.status === "picked_up";

        return (
          <article className={compact ? "compact-order workflow-order" : "compact-order workflow-order"} key={order.id}>
            <div className="product-mark">C</div>
            <div className="compact-info">
              <strong>{order.order_no}</strong>
              <span>{order.delivery_city} · {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(order.created_at))}</span>
              {order.items.length > 0 && <span>{order.items.map((item) => `${item.product_name} · ${item.quantity} ${item.unit}`).join(" / ")}</span>}
              {order.notes && <span>{order.notes}</span>}
            </div>
            <div className="compact-status">
              <strong>{formatFcfa(order.total_fcfa)}</strong>
              <span className={`status-badge ${order.status === "paid" || order.status === "delivered" ? "status-green" : order.status === "cancelled" ? "status-gray" : "status-orange"}`}>{statusLabels[order.status]}</span>
            </div>
            {(canAcceptOrder || canCancel || canPickup || canDeliver || availableDelivery || canConfirmDelivery || canConfirmPaid || canReportCommission) && (
              <div className="workflow-actions">
                {canAcceptOrder && (
                  <>
                    <label htmlFor={`price-${order.id}`}>Prix total (F)</label>
                    <input className="form-input" id={`price-${order.id}`} type="number" min="1" step="1" inputMode="numeric" value={totalByOrder[order.id] ?? ""} onChange={(event) => setTotalByOrder((current) => ({ ...current, [order.id]: event.target.value }))} />
                    <button className="primary-button" type="button" disabled={busyId === order.id} onClick={() => void runAction(order, "accept")}>{busyId === order.id ? "Acceptation…" : "Accepter la demande"}</button>
                  </>
                )}
                {availableDelivery && <button className="primary-button" type="button" disabled={busyId === order.id} onClick={() => void runAction(order, "accept")}>Prendre cette course</button>}
                {canPickup && <button className="primary-button" type="button" disabled={busyId === order.id} onClick={() => void runAction(order, "pickup")}>Marquer enlevée</button>}
                {canDeliver && <button className="primary-button" type="button" disabled={busyId === order.id} onClick={() => void runAction(order, "deliver")}>Marquer livrée</button>}
                {canConfirmDelivery && <button className="primary-button" type="button" disabled={busyId === order.id} onClick={() => void runAction(order, "received")}>Confirmer la réception</button>}
                {canConfirmPaid && <button className="primary-button" type="button" disabled={busyId === order.id} onClick={() => void runAction(order, "confirm")}>Confirmer le paiement reçu</button>}
                {canReportCommission && (
                  <>
                    <label htmlFor={`payment-method-${order.id}`}>Paiement de la commission · {formatFcfa(order.commission_fcfa)}</label>
                    <select className="form-input" id={`payment-method-${order.id}`} value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}>
                      <option value="tmoney">T-Money</option><option value="flooz">Flooz</option><option value="cash">Espèces</option>
                    </select>
                    <input className="form-input" aria-label="Référence de transaction" placeholder="Référence (facultatif)" value={referenceByOrder[order.id] ?? ""} onChange={(event) => setReferenceByOrder((current) => ({ ...current, [order.id]: event.target.value }))} />
                    <button className="primary-button" type="button" disabled={busyId === order.id} onClick={() => void runAction(order, "commission")}>Déclarer la commission payée</button>
                  </>
                )}
                {canCancel && <button className="outline-button" type="button" disabled={busyId === order.id} onClick={() => void runAction(order, "cancel")}>Annuler la demande</button>}
                {messageByOrder[order.id] && <p className="form-message" role="alert">{messageByOrder[order.id]}</p>}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function StockManager({ items }: { items: StockItem[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setMessage("");
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const unit = String(formData.get("unit") ?? "").trim();
    const quantity = Number(formData.get("quantity"));
    const priceValue = String(formData.get("price") ?? "");
    const unitPrice = priceValue ? Number(priceValue) : null;
    if (!name || !unit || !Number.isFinite(quantity) || quantity < 0 || (unitPrice !== null && (!Number.isSafeInteger(unitPrice) || unitPrice < 0))) {
      setMessage("Vérifiez le produit, la quantité et le prix unitaire.");
      setBusy(false);
      return;
    }

    try {
      const { error } = await createClient().from("stock_items").insert({
        name, unit, quantity, unit_price_fcfa: unitPrice, is_available: true,
      });
      if (error) {
        setMessage(`Le produit n’a pas été ajouté : ${error.message}`);
        return;
      }
      form.reset();
      setMessage("Produit ajouté au stock.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Le produit n’a pas été ajouté.");
    } finally {
      setBusy(false);
    }
  }

  async function updateItem(id: string, change: { is_available?: boolean; quantity?: number; unit_price_fcfa?: number | null } | null) {
    if (!change && !window.confirm("Supprimer définitivement ce produit du stock ?")) return;
    setBusy(true);
    setMessage("");
    try {
      const query = createClient().from("stock_items");
      const result = change
        ? await query.update(change).eq("id", id)
        : await query.delete().eq("id", id);
      if (result.error) {
        setMessage(`La modification du stock a échoué : ${result.error.message}`);
        return;
      }
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "La modification du stock a échoué.");
    } finally {
      setBusy(false);
    }
  }

  async function saveItemDetails(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const quantity = Number(formData.get("quantity"));
    const priceValue = String(formData.get("price") ?? "");
    const unitPrice = priceValue ? Number(priceValue) : null;
    if (!Number.isFinite(quantity) || quantity < 0 || (unitPrice !== null && (!Number.isSafeInteger(unitPrice) || unitPrice < 0))) {
      setMessage("Vérifiez la quantité et le prix unitaire.");
      return;
    }
    await updateItem(id, { quantity, unit_price_fcfa: unitPrice });
  }

  return (
    <div>
      <form className="workflow-form stock-form" onSubmit={addItem}>
        <label htmlFor="stock-name">Nouveau produit</label>
        <input className="form-input" id="stock-name" name="name" required maxLength={100} placeholder="Ex. Maïs" />
        <div className="workflow-item-row">
          <input className="form-input" name="quantity" aria-label="Quantité en stock" type="number" min="0" step="any" required placeholder="Quantité" />
          <input className="form-input" name="unit" aria-label="Unité" defaultValue="kg" required maxLength={20} />
          <input className="form-input" name="price" aria-label="Prix unitaire en FCFA" type="number" min="0" step="1" placeholder="Prix F" />
        </div>
        <button className="primary-button" type="submit" disabled={busy}>{busy ? "Enregistrement…" : "Ajouter au stock"}</button>
      </form>
      {message && <p className={message.startsWith("Produit") ? "success-message" : "form-message"} role="status">{message}</p>}
      {items.length === 0 ? <p className="empty-state">Ajoutez vos produits pour les présenter aux commerçants.</p> : items.map((item) => (
        <article className="stock-item" key={item.id}>
          <div className="stock-symbol">{item.name.slice(0, 1).toUpperCase()}</div>
          <div className="stock-details">
            <strong>{item.name}</strong>
            <small>{item.unit} · {item.is_available ? "Disponible" : "Indisponible"}</small>
            <form className="stock-edit-fields" onSubmit={(event) => void saveItemDetails(event, item.id)}>
              <input className="form-input" name="quantity" aria-label={`Quantité de ${item.name}`} type="number" min="0" step="any" defaultValue={item.quantity} required />
              <input className="form-input" name="price" aria-label={`Prix unitaire de ${item.name}`} type="number" min="0" step="1" defaultValue={item.unit_price_fcfa ?? ""} placeholder="Prix F" />
              <button className="stock-toggle" type="submit" disabled={busy}>Enregistrer</button>
            </form>
          </div>
          <button className="stock-toggle" type="button" disabled={busy} onClick={() => void updateItem(item.id, { is_available: !item.is_available })}>{item.is_available ? "Masquer" : "Publier"}</button>
          <button className="stock-toggle" type="button" disabled={busy} onClick={() => void updateItem(item.id, null)}>Supprimer</button>
        </article>
      ))}
    </div>
  );
}
