"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "../lib/supabase/client";

type AccountRole = "boutique" | "producteur" | "livreur" | "relais" | "admin";
type RegistrationRole = Exclude<AccountRole, "admin" | "relais">;
type AuthMode = "login" | "signup";

const roles: { value: RegistrationRole; label: string; detail: string; icon: string }[] = [
  { value: "livreur", label: "Livreur", detail: "Je livre les commandes", icon: "↗" },
  { value: "boutique", label: "Commerçant", detail: "Je m’approvisionne", icon: "▣" },
  { value: "producteur", label: "Fournisseur", detail: "Je vends mes produits", icon: "⌂" },
];

function phoneToEmail(value: string) {
  const digits = value.replace(/\D/g, "");
  const international = digits.length === 8 ? `228${digits}` : digits;

  if (!/^228\d{8}$/.test(international)) {
    throw new Error("Entrez un numéro togolais valide à 8 chiffres.");
  }

  return {
    phone: international,
    email: `${international}@users.cytrade.app`,
  };
}

function rolePath(role: unknown): string | null {
  if (role === "boutique" || role === "producteur" || role === "livreur" || role === "relais" || role === "admin") {
    return `/${role}`;
  }

  return null;
}

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [role, setRole] = useState<RegistrationRole>("boutique");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function openUserSpace(userId: string) {
    const supabase = createClient();
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      setMessage("Impossible de lire votre profil. Vérifiez que le schéma SQL Supabase a été appliqué.");
      return;
    }

    const destination = rolePath(profile?.role);
    if (!destination) {
      setMessage("Votre profil n’a pas de rôle valide. Contactez l’administration.");
      return;
    }

    router.replace(destination);
  }

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);

    try {
      const formData = new FormData(event.currentTarget);
      const { email } = phoneToEmail(String(formData.get("phone") ?? ""));
      const pin = String(formData.get("pin") ?? "");
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({ email, password: pin });

      if (error) {
        setMessage("Connexion impossible. Vérifiez votre numéro et votre code PIN.");
        return;
      }

      if (!data.user) {
        setMessage("La connexion n’a pas retourné de compte utilisateur.");
        return;
      }

      await openUserSpace(data.user.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Une erreur de connexion est survenue.");
    } finally {
      setBusy(false);
    }
  }

  async function submitSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);

    try {
      const formData = new FormData(event.currentTarget);
      const fullName = String(formData.get("name") ?? "").trim();
      const city = String(formData.get("city") ?? "").trim();
      const { phone, email } = phoneToEmail(String(formData.get("phone") ?? ""));
      const pin = String(formData.get("pin") ?? "");
      const pinConfirm = String(formData.get("pinConfirm") ?? "");

      if (!/^\d{6}$/.test(pin)) {
        setMessage("Le code PIN doit contenir exactement 6 chiffres.");
        return;
      }
      if (pin !== pinConfirm) {
        setMessage("Les deux codes PIN ne correspondent pas.");
        return;
      }

      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email,
        password: pin,
        options: {
          data: {
            phone,
            full_name: fullName,
            city,
            role,
          },
        },
      });

      if (error) {
        setMessage(error.message.includes("already registered")
          ? "Ce numéro possède déjà un compte. Connectez-vous."
          : "La création du compte a échoué. Vérifiez les réglages Auth de Supabase.");
        return;
      }

      if (!data.user) {
        setMessage("Supabase n’a pas retourné le nouveau compte.");
        return;
      }

      if (!data.session) {
        setMessage("Compte créé. Désactivez la confirmation d’adresse e-mail dans Supabase, puis connectez-vous avec votre numéro et votre PIN.");
        setMode("login");
        return;
      }

      await openUserSpace(data.user.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Une erreur d’inscription est survenue.");
    } finally {
      setBusy(false);
    }
  }

  const isSignup = mode === "signup";

  return (
    <main className="auth-screen">
      <div className="auth-brand">
        <Image src="/cy-business-icone-1024.png" alt="CY-BUSINESS" width={112} height={112} priority />
        <span className="auth-brand-name">CY-BUSINESS</span>
        <span className="auth-service-label">CY-TRADE AFRICA</span>
      </div>

      <section className="auth-card">
        <div className="auth-heading">
          <span className="eyebrow">{isSignup ? "Rejoignez CY-TRADE" : "Bienvenue"}</span>
          <h1>{isSignup ? "Créer un compte" : "Connectez-vous"}</h1>
          <p>{isSignup ? "Choisissez votre activité pour commencer" : "Avec votre numéro de téléphone"}</p>
        </div>

        <form onSubmit={isSignup ? submitSignup : submitLogin}>
          {isSignup && (
            <>
              <label htmlFor="signup-name">Nom complet</label>
              <input className="form-input" id="signup-name" name="name" autoComplete="name" placeholder="Ex. Ama Agbeko" required minLength={2} />
            </>
          )}

          <label htmlFor="auth-phone">Numéro de téléphone</label>
          <div className="phone-field">
            <span>+228</span>
            <input id="auth-phone" name="phone" inputMode="numeric" autoComplete="tel-national" placeholder="90123456" maxLength={8} pattern="[0-9]{8}" required />
          </div>

          {isSignup && (
            <>
              <label htmlFor="signup-city">Ville</label>
              <input className="form-input" id="signup-city" name="city" autoComplete="address-level2" placeholder="Ex. Lomé" required minLength={2} />
              <fieldset className="role-picker">
                <legend>Type de compte</legend>
                {roles.map((item) => (
                  <label className="role-option" key={item.value}>
                    <input
                      type="radio"
                      name="role"
                      value={item.value}
                      checked={role === item.value}
                      onChange={() => setRole(item.value)}
                    />
                    <span className="role-symbol">{item.icon}</span>
                    <span><strong>{item.label}</strong><small>{item.detail}</small></span>
                  </label>
                ))}
              </fieldset>
            </>
          )}

          <label htmlFor="auth-pin">{isSignup ? "Créer un code PIN à 6 chiffres" : "Code PIN"}</label>
          <input
            className="form-input pin-input"
            id="auth-pin"
            name="pin"
            type="password"
            inputMode="numeric"
            autoComplete={isSignup ? "new-password" : "current-password"}
            placeholder="6 chiffres"
            minLength={6}
            maxLength={6}
            pattern="[0-9]{6}"
            required
          />

          {isSignup && (
            <>
              <label htmlFor="signup-pin-confirm">Confirmer le code PIN</label>
              <input
                className="form-input pin-input"
                id="signup-pin-confirm"
                name="pinConfirm"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                placeholder="Répétez le code PIN"
                minLength={6}
                maxLength={6}
                pattern="[0-9]{6}"
                required
              />
            </>
          )}

          {message && <p className="form-message" role="alert">{message}</p>}
          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? "Veuillez patienter…" : isSignup ? "Créer mon compte" : "Se connecter"}
          </button>
        </form>

        {!isSignup && (
          <button className="forgot-button" type="button" onClick={() => setMessage("Contactez votre relais ou l’administration pour réinitialiser votre PIN.")}>
            Code PIN oublié ?
          </button>
        )}
        <button
          className="register-link"
          type="button"
          onClick={() => {
            setMessage("");
            setMode(isSignup ? "login" : "signup");
          }}
        >
          {isSignup ? "J’ai déjà un compte · Connexion" : "Créer un compte"}
        </button>

        {isSignup && (
          <p className="registration-note">
            Les comptes fournisseur et livreur seront activés après validation de l’administration.
          </p>
        )}
      </section>
    </main>
  );
}
