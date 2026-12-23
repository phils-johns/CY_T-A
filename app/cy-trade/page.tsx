import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Building2 } from "lucide-react";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = {
  title: "Connexion CY-TRADE AFRICA",
  description: "Connectez-vous à CY-TRADE AFRICA ou créez un compte.",
};

export default function CyTradePage() {
  return (
    <>
      <nav className="cy-trade-return" aria-label="Autres services CY-BUSINESS">
        <Link href="/"><ArrowLeft size={15} /> CY-BUSINESS</Link>
        <Link href="/cy-rent"><Building2 size={15} /> CY-rent</Link>
      </nav>
      <AuthForm />
    </>
  );
}
