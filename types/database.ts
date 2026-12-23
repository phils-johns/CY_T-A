export type UserRole = "boutique" | "producteur" | "livreur" | "relais" | "admin";
export type OrderStatus = "pending" | "accepted" | "in_delivery" | "delivered" | "paid" | "cancelled";
export type CommissionStatus = "none" | "due" | "declared" | "settled";
export type DeliveryStatus = "open" | "accepted" | "picked_up" | "delivered";
export type PaymentStatus = "declared" | "confirmed" | "rejected";
export type PaymentKind = "order_payment" | "commission";
export type PaymentMethod = "tmoney" | "flooz" | "cash";

type Table<Row> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};

export interface Database {
  public: {
    Tables: {
      profiles: Table<{
        id: string;
        phone: string;
        full_name: string;
        role: UserRole;
        city: string | null;
        zone: string | null;
        is_active: boolean;
        must_change_pin: boolean;
        created_by: string | null;
        created_at: string;
      }>;
      settings: Table<{ key: string; value: string }>;
      cy_rent_listings: Table<{
        id: string;
        title: string;
        description: string;
        location: string;
        price_fcfa: number;
        image_url: string;
        image_path: string;
        is_published: boolean;
        created_at: string;
      }>;
      stock_items: Table<{
        id: string;
        producer_id: string;
        name: string;
        unit: string;
        quantity: number;
        unit_price_fcfa: number | null;
        is_available: boolean;
        photo_url: string | null;
        created_at: string;
      }>;
      orders: Table<{
        id: string;
        order_no: string;
        boutique_id: string;
        entered_by: string | null;
        producer_id: string | null;
        delivery_city: string;
        notes: string | null;
        total_fcfa: number | null;
        commission_fcfa: number | null;
        commission_status: CommissionStatus;
        status: OrderStatus;
        created_at: string;
        accepted_at: string | null;
        paid_at: string | null;
      }>;
      order_items: Table<{
        id: string;
        order_id: string;
        product_name: string;
        quantity: number;
        unit: string;
      }>;
      deliveries: Table<{
        id: string;
        order_id: string;
        livreur_id: string | null;
        relais_id: string | null;
        package: "small" | "large";
        delivery_fee_fcfa: number | null;
        relay_fee_fcfa: number | null;
        status: DeliveryStatus;
        accepted_at: string | null;
        delivered_at: string | null;
      }>;
      payments: Table<{
        id: string;
        order_id: string;
        kind: PaymentKind;
        amount_fcfa: number;
        method: PaymentMethod;
        tx_ref: string | null;
        proof_url: string | null;
        status: PaymentStatus;
        declared_by: string;
        confirmed_by: string | null;
        created_at: string;
      }>;
    };
    Views: Record<string, never>;
    Functions: {
      accept_order: { Args: { p_order_id: string; p_total_fcfa: number }; Returns: string };
      create_order: {
        Args: {
          p_boutique_id: string;
          p_delivery_city: string;
          p_notes: string | null;
          p_items: { product_name: string; quantity: number; unit: string }[];
        };
        Returns: string;
      };
      cancel_order: { Args: { p_order_id: string }; Returns: undefined };
      accept_delivery: { Args: { p_delivery_id: string }; Returns: undefined };
      set_delivery_status: {
        Args: { p_delivery_id: string; p_status: "picked_up" | "delivered" };
        Returns: undefined;
      };
      confirm_delivery_received: { Args: { p_order_id: string }; Returns: undefined };
      confirm_order_payment: { Args: { p_order_id: string }; Returns: undefined };
      report_commission: {
        Args: { p_order_id: string; p_method: PaymentMethod; p_tx_ref: string | null };
        Returns: string;
      };
      admin_confirm_payment: {
        Args: { p_payment_id: string; p_approved: boolean };
        Returns: undefined;
      };
      admin_set_user_active: { Args: { p_user_id: string; p_active: boolean }; Returns: undefined };
      admin_dashboard_summary: {
        Args: Record<string, never>;
        Returns: {
          total_orders: number;
          orders_in_progress: number;
          commissions_due: number;
          accounts_to_validate: number;
          payments_to_review: number;
        }[];
      };
    };
    Enums: {
      user_role: UserRole;
      order_status: OrderStatus;
      commission_status: CommissionStatus;
      delivery_status: DeliveryStatus;
      package_size: "small" | "large";
      pay_method: PaymentMethod;
      pay_kind: PaymentKind;
      pay_status: PaymentStatus;
    };
    CompositeTypes: Record<string, never>;
  };
}
