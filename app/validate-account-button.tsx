"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "../lib/supabase/client";

export function ValidateAccountButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function validateAccount() {
    setBusy(true);
    setErrorMessage("");

    try {
      const { error } = await createClient().rpc("admin_set_user_active", {
        p_user_id: userId,
        p_active: true,
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "La validation du compte a échoué.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-validation-action">
      <button className="small-action" type="button" onClick={validateAccount} disabled={busy}>
        {busy ? "Validation…" : "Valider"}
      </button>
      {errorMessage && <p className="form-message" role="alert">{errorMessage}</p>}
    </div>
  );
}
