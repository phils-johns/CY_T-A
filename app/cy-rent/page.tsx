import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { createClient } from "../../lib/supabase/server";
import type { Database } from "../../types/database";

export const metadata: Metadata = {
  title: "CY-rent | Trouvez votre appartement à Lomé",
  description: "Des appartements sélectionnés avec soin pour votre prochain chez-vous à Lomé.",
};

type RentListing = Database["public"]["Tables"]["cy_rent_listings"]["Row"];

function whatsappUrl(message: string) {
  return `https://wa.me/22879905677?text=${encodeURIComponent(message)}`;
}

export default async function CyRentPage() {
  const supabase = await createClient();
  const { data: listings, error: listingsError } = await supabase
    .from("cy_rent_listings")
    .select("*")
    .eq("is_published", true)
    .order("created_at", { ascending: false });
  const apartments: RentListing[] = listings ?? [];

  return (
    <main className="rent-page">
      <header className="rent-header">
        <div className="rent-brand">
          <Link className="rent-wordmark" href="/" aria-label="Accueil CY-BUSINESS">
            <Image src="/cy-business-icone-1024.png" alt="" width={44} height={44} priority />
            <span>CY-BUSINESS</span>
          </Link>
          <span className="rent-brand-service">CY-rent</span>
        </div>
        <nav className="rent-desktop-nav" aria-label="Navigation principale">
          <a href="#logements">Nos logements</a>
          <a href="#engagements">Notre accompagnement</a>
          <a className="rent-contact-link" href={whatsappUrl("Bonjour, je cherche un appartement avec CY-rent.")} target="_blank" rel="noopener noreferrer">Parlons de votre projet <ArrowUpRight size={16} /></a>
        </nav>
        <a className="rent-mobile-contact" href="#logements" aria-label="Découvrir les logements">
          <ArrowUpRight size={19} />
        </a>
      </header>

      <section className="rent-hero" id="accueil">
        <div className="rent-hero-copy">
          <span className="rent-overline"><span /> Votre prochain chez-vous, tout simplement</span>
          <h1>Un lieu à vous.<br /><em>Une vie qui commence.</em></h1>
          <p>On vous aide à trouver un appartement où vous vous sentirez vraiment chez vous, à Lomé et autour.</p>
          <div className="rent-hero-actions">
            <a className="rent-primary-button" href="#logements">Explorer les logements <ArrowRight size={18} /></a>
            <a className="rent-text-link" href="#engagements">Comment ça marche <ArrowDown size={16} /></a>
          </div>
          <div className="rent-trust-note"><ShieldCheck size={18} /><span>Des visites accompagnées, des informations claires.</span></div>
        </div>
        <div className="rent-hero-visual">
          <div
            className="rent-hero-photo"
            role="img"
            aria-label="Salon lumineux et chaleureux dans un appartement"
          />
          <div className="rent-photo-label">
            <span className="rent-label-icon"><MapPin size={16} /></span>
            <span><strong>Lomé, Togo</strong><small>La bonne adresse vous attend</small></span>
          </div>
          <div className="rent-floating-note"><Sparkles size={16} /><span>Un chez-vous, à votre rythme.</span></div>
        </div>
        <a className="rent-scroll-cue" href="#logements" aria-label="Faire défiler vers les logements"><span /> Faites défiler</a>
      </section>

      <section className="rent-listings" id="logements">
        <div className="rent-section-heading">
          <div>
            <span className="rent-overline">Une sélection pour vous</span>
            <h2>Des lieux où il fait bon vivre.</h2>
          </div>
          <a className="rent-all-link" href="#contact">Parcourir les logements <ArrowRight size={17} /></a>
        </div>

        <div className="rent-filter-row">
          <span><MapPin size={16} /> Lomé et environs</span>
          <span><Building2 size={16} /> Appartements</span>
          <span><SlidersHorizontal size={16} /> Sélectionnés avec soin</span>
        </div>

        {listingsError && (
          <p className="rent-listings-error" role="alert">
            Les logements n’ont pas pu être chargés. Vérifiez la configuration Supabase et le script CY-rent.
          </p>
        )}
        {!listingsError && apartments.length === 0 && (
          <p className="rent-listings-empty">
            Aucun logement n’est publié pour le moment. <a href={whatsappUrl("Bonjour, je souhaite être informé(e) des logements disponibles.")} target="_blank" rel="noopener noreferrer">Écrivez-nous sur WhatsApp.</a>
          </p>
        )}
        <div className="rent-listing-grid">
          {apartments.map((apartment) => (
            <article className="rent-listing-card" key={apartment.id}>
              <a
                className="rent-listing-photo"
                href={whatsappUrl(`Bonjour, je suis intéressé(e) par « ${apartment.title} » à ${apartment.location}, proposé à ${new Intl.NumberFormat("fr-FR").format(apartment.price_fcfa)} F par mois.`)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Contacter CY-rent sur WhatsApp au sujet de ${apartment.title}`}
              >
                <Image
                  className="rent-listing-image"
                  src={apartment.image_url}
                  alt={apartment.title}
                  fill
                  sizes="(max-width: 640px) 45vw, (max-width: 900px) 30vw, 420px"
                  unoptimized
                />
                <span className="rent-listing-tag"><span />Disponible</span>
                <span className="rent-photo-arrow"><ArrowUpRight size={18} /></span>
              </a>
              <div className="rent-listing-details">
                <div className="rent-listing-location"><MapPin size={14} />{apartment.location}</div>
                <h3>{apartment.title}</h3>
                <p className="rent-listing-description">{apartment.description}</p>
                <div className="rent-listing-bottom">
                  <a
                    className="rent-listing-contact"
                    href={whatsappUrl(`Bonjour, je souhaite organiser une visite pour « ${apartment.title} » à ${apartment.location}.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Demander une visite <ArrowUpRight size={15} />
                  </a>
                  <span className="rent-price"><strong>{new Intl.NumberFormat("fr-FR").format(apartment.price_fcfa)}</strong> <small>F / mois</small></span>
                </div>
              </div>
            </article>
          ))}
        </div>
        <p className="rent-listing-note">Contactez CY-rent sur WhatsApp pour vérifier la disponibilité et organiser une visite.</p>
      </section>

      <section className="rent-approach" id="engagements">
        <div className="rent-approach-image" role="img" aria-label="Appartement accueillant avec un coin repas lumineux" />
        <div className="rent-approach-copy">
          <span className="rent-overline">Bien plus qu’une adresse</span>
          <h2>On est là pour rendre la recherche plus simple.</h2>
          <p>Un interlocuteur à l’écoute, des visites organisées et un accompagnement clair, de votre première question à la remise des clés.</p>
          <ul>
            <li><span><Check size={15} /></span> Des annonces présentées avec transparence</li>
            <li><span><Check size={15} /></span> Des visites organisées selon vos disponibilités</li>
            <li><span><Check size={15} /></span> Un accompagnement à chaque étape</li>
          </ul>
          <a className="rent-primary-button" href={whatsappUrl("Bonjour, je recherche un appartement avec CY-rent.")} target="_blank" rel="noopener noreferrer">Parlons de votre recherche <ArrowRight size={18} /></a>
        </div>
      </section>

      <section className="rent-contact" id="contact">
        <div>
          <span className="rent-overline">Il y a un endroit pour vous</span>
          <h2>Votre prochain chapitre<br /><em>commence ici.</em></h2>
        </div>
        <a className="rent-contact-button" href={whatsappUrl("Bonjour, je souhaite en savoir plus sur les logements CY-rent.")} target="_blank" rel="noopener noreferrer">Écrivez-nous sur WhatsApp <ArrowUpRight size={18} /></a>
        <span className="rent-contact-decoration" aria-hidden="true">CY</span>
      </section>

      <footer className="rent-footer">
        <div className="rent-brand">
          <Link className="rent-wordmark" href="/" aria-label="Accueil CY-BUSINESS">
            <Image src="/cy-business-icone-1024.png" alt="" width={40} height={40} />
            <span>CY-BUSINESS</span>
          </Link>
          <span className="rent-brand-service">CY-rent</span>
        </div>
        <span>Des clés pour vous sentir chez vous.</span>
        <small>© {new Date().getFullYear()} CY-rent <a href="/cy-rent/admin">Administration</a></small>
      </footer>

      <nav className="rent-dock" aria-label="Navigation rapide">
        <a className="rent-dock-link rent-dock-current" href="#accueil"><span className="rent-dock-dot" />Accueil</a>
        <a className="rent-dock-link" href="#logements">Logements</a>
        <a className="rent-dock-link" href="#engagements">L’agence</a>
        <a className="rent-dock-trade" href="/cy-trade" aria-label="Aller à CY-TRADE AFRICA"><span>CY</span><span>CY-TRADE</span><ArrowUpRight size={14} /></a>
      </nav>
    </main>
  );
}
