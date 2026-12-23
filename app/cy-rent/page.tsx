import type { Metadata } from "next";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BedDouble,
  Building2,
  Check,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";

export const metadata: Metadata = {
  title: "CY-rent | Trouvez votre appartement à Lomé",
  description: "Des appartements sélectionnés avec soin pour votre prochain chez-vous à Lomé.",
};

const apartments = [
  {
    name: "Le calme des jardins",
    area: "Agoè · Lomé",
    rooms: "2 chambres",
    price: "180 000",
    tag: "Coup de cœur",
    className: "rent-photo-garden",
  },
  {
    name: "Lumière sur la ville",
    area: "Tokoin · Lomé",
    rooms: "3 chambres",
    price: "250 000",
    tag: "Disponible",
    className: "rent-photo-city",
  },
  {
    name: "Douceur du bord de mer",
    area: "Bè · Lomé",
    rooms: "2 chambres",
    price: "210 000",
    tag: "Nouveau",
    className: "rent-photo-coast",
  },
];

export default function CyRentPage() {
  return (
    <main className="rent-page">
      <header className="rent-header">
        <a className="rent-wordmark" href="#accueil" aria-label="CY-rent, accueil">
          CY<span>-rent</span><i>.</i>
        </a>
        <nav className="rent-desktop-nav" aria-label="Navigation principale">
          <a href="#logements">Nos logements</a>
          <a href="#engagements">Notre accompagnement</a>
          <a className="rent-contact-link" href="#contact">Parlons de votre projet <ArrowUpRight size={16} /></a>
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

        <div className="rent-listing-grid">
          {apartments.map((apartment) => (
            <article className="rent-listing-card" key={apartment.name}>
              <a className={`rent-listing-photo ${apartment.className}`} href="#contact" aria-label={`En savoir plus sur ${apartment.name}`}>
                <span className="rent-listing-tag"><span />{apartment.tag}</span>
                <span className="rent-photo-arrow"><ArrowUpRight size={18} /></span>
              </a>
              <div className="rent-listing-details">
                <div className="rent-listing-location"><MapPin size={14} />{apartment.area}</div>
                <h3>{apartment.name}</h3>
                <div className="rent-listing-bottom">
                  <span className="rent-room-count"><BedDouble size={16} />{apartment.rooms}</span>
                  <span className="rent-price"><strong>{apartment.price}</strong> <small>F / mois</small></span>
                </div>
              </div>
            </article>
          ))}
        </div>
        <p className="rent-listing-note">Ces logements sont présentés à titre indicatif. Contactez-nous pour connaître les disponibilités et organiser une visite.</p>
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
          <a className="rent-primary-button" href="#contact">Parlons de votre recherche <ArrowRight size={18} /></a>
        </div>
      </section>

      <section className="rent-contact" id="contact">
        <div>
          <span className="rent-overline">Il y a un endroit pour vous</span>
          <h2>Votre prochain chapitre<br /><em>commence ici.</em></h2>
        </div>
        <a className="rent-contact-button" href="#logements">Découvrir les logements <ArrowUpRight size={18} /></a>
        <span className="rent-contact-decoration" aria-hidden="true">CY</span>
      </section>

      <footer className="rent-footer">
        <a className="rent-wordmark" href="#accueil" aria-label="CY-rent, accueil">CY<span>-rent</span><i>.</i></a>
        <span>Des clés pour vous sentir chez vous.</span>
        <small>© {new Date().getFullYear()} CY-rent</small>
      </footer>

      <nav className="rent-dock" aria-label="Navigation rapide">
        <a className="rent-dock-link rent-dock-current" href="#accueil"><span className="rent-dock-dot" />Accueil</a>
        <a className="rent-dock-link" href="#logements">Logements</a>
        <a className="rent-dock-link" href="#engagements">L’agence</a>
        <a className="rent-dock-trade" href="/" aria-label="Aller à CY-TRADE AFRICA"><span>CY</span><span>CY-TRADE</span><ArrowUpRight size={14} /></a>
      </nav>
    </main>
  );
}
