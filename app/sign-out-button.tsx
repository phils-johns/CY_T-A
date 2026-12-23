"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "../lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function signOut() {
    setBusy(true);
    setErrorMessage("");

    try {
      const { error } = await createClient().auth.signOut();
      if (error) {
        setErrorMessage("La déconnexion a échoué. Vérifiez votre connexion puis réessayez.");
        return;
      }

      router.replace("/cy-trade");
      router.refresh();
    } catch {
      setErrorMessage("La déconnexion a échoué. Vérifiez votre connexion puis réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button className="exit-preview" type="button" onClick={signOut} disabled={busy}>
        {busy ? "Déconnexion…" : "Déconnexion"}
      </button>
      {errorMessage && <p className="form-message" role="alert">{errorMessage}</p>}
    </div>
  );
}
