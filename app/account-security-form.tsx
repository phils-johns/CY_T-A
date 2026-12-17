"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "../lib/supabase/client";

export function AccountSecurityForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function changePin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    const formData = new FormData(event.currentTarget);
    const pin = String(formData.get("pin") ?? "");
    const confirmation = String(formData.get("confirmation") ?? "");
    if (!/^\d{6}$/.test(pin) || pin !== confirmation) {
      setMessage("Choisissez un PIN de 6 chiffres et confirmez-le correctement.");
      setBusy(false);
      return;
    }

    try {
      const supabase = createClient();
      const { data: authData, error: authError } = await supabase.auth.updateUser({ password: pin });
      if (authError) {
        setMessage(`Le PIN n’a pas pu être changé : ${authError.message}`);
        return;
      }

      const { error: profileError } = await supabase
        .from("profiles")
        .update({ must_change_pin: false })
        .eq("id", authData.user.id);
      if (profileError) {
        setMessage(`Votre PIN est changé, mais la validation du profil a échoué : ${profileError.message}`);
        return;
      }

      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Le PIN n’a pas pu être changé.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="workflow-form" onSubmit={changePin}>
      <label htmlFor="new-pin">Nouveau PIN à 6 chiffres</label>
      <input className="form-input" id="new-pin" name="pin" type="password" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} required />
      <label htmlFor="confirm-new-pin">Confirmer le PIN</label>
      <input className="form-input" id="confirm-new-pin" name="confirmation" type="password" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} required />
      {message && <p className="form-message" role="alert">{message}</p>}
      <button className="primary-button" type="submit" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer mon PIN"}</button>
    </form>
  );
}
