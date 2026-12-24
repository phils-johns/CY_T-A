import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Building2 } from "lucide-react";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = {
  title: "Connexion CY-TRADE AFRICA",
  description: "Connectez-vous à CY-TRADE AFRICA ou créez un compte.",
};

export default function CyTradePage() {
  return (
    <>
      <nav className="cy-trade-return" aria-label="Autres services CY-BUSINESS">
        <Link href="/" aria-label="Retour à l’accueil CY-BUSINESS">
          <Image src="/logo-cy-business.png" alt="" width={120} height={31} priority />
        </Link>
        <Link href="/cy-rent"><Building2 size={15} /> CY-rent</Link>
      </nav>
      <AuthForm />
    </>
  );
}
