import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  Globe2,
  Handshake,
  Leaf,
  MapPin,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

export default function HomePage() {
  return (
    <main className="business-page">
      <header className="business-header">
        <Link className="business-wordmark" href="/" aria-label="CY-BUSINESS, accueil">
          <Image src="/cy-business-icone-1024.png" alt="" width={52} height={52} priority />
          <span className="business-brand-text">CY-BUSINESS<small>Commerce · Logement</small></span>
        </Link>
        <nav className="business-navigation" aria-label="Navigation principale">
          <a href="#solutions">Nos solutions</a>
          <a href="#vision">Notre vision</a>
          <a className="business-nav-cta" href="#solutions">Découvrir <ArrowUpRight size={15} /></a>
        </nav>
        <a className="business-mobile-menu" href="#solutions" aria-label="Découvrir nos solutions">
          <ArrowUpRight size={19} />
        </a>
      </header>

      <section className="business-hero">
        <div className="business-hero-copy">
          <span className="business-eyebrow"><span /> Un écosystème tourné vers l’avenir</span>
          <h1>Nous faisons grandir<br />les idées <em>qui nous rapprochent.</em></h1>
          <p>
            CY-BUSINESS imagine des services utiles et accessibles pour accompagner
            les personnes, les projets et les entreprises au Togo.
          </p>
          <div className="business-hero-actions">
            <a className="business-primary-button" href="#solutions">Découvrir nos solutions <ArrowRight size={18} /></a>
            <a className="business-secondary-link" href="#vision">Qui sommes-nous ?</a>
          </div>
          <div className="business-hero-note"><MapPin size={16} /><span>Des solutions pensées ici, pour aller plus loin.</span></div>
        </div>
        <div className="business-hero-art" role="img" aria-label="Architecture contemporaine au soleil">
          <div className="business-art-shape business-art-shape-one" />
          <div className="business-art-shape business-art-shape-two" />
          <div className="business-hero-image" />
          <div className="business-image-caption"><span>CY-BUSINESS</span><span>Des idées en mouvement</span></div>
          <div className="business-art-badge"><Sparkles size={16} /><span>Deux services.<br /><strong>Une même ambition.</strong></span></div>
        </div>
        <a className="business-scroll-cue" href="#solutions"><span /> Faites défiler</a>
      </section>

      <section className="business-solutions" id="solutions">
        <div className="business-section-heading">
          <div>
            <span className="business-eyebrow"><span /> Nos activités</span>
            <h2>Deux façons de vous accompagner.</h2>
          </div>
          <p>Des plateformes indépendantes, réunies par une même attention : vous simplifier la vie.</p>
        </div>

        <div className="business-solution-grid">
          <article className="business-solution-card business-trade-card">
            <div className="business-solution-visual business-trade-visual">
              <span className="business-solution-index">01 / COMMERCE</span>
              <div className="business-solution-symbol"><Globe2 size={29} /></div>
              <span className="business-visual-word">ENSEMBLE<br />ON AVANCE.</span>
            </div>
            <div className="business-solution-content">
              <span className="business-solution-kicker"><span /> CY-TRADE AFRICA</span>
              <h3>Le commerce, plus proche de celles et ceux qui le font.</h3>
              <p>
                Une plateforme qui connecte commerçants, producteurs et livreurs
                pour faciliter l’approvisionnement au Togo.
              </p>
              <ul>
                <li><Check size={15} /> Des producteurs et commerçants connectés</li>
                <li><Check size={15} /> Des commandes et livraisons suivies</li>
              </ul>
              <Link className="business-card-link" href="/cy-trade">Découvrir CY-TRADE <ArrowUpRight size={17} /></Link>
            </div>
          </article>

          <article className="business-solution-card business-rent-card">
            <div className="business-solution-visual business-rent-visual">
              <span className="business-solution-index">02 / HABITAT</span>
              <div className="business-solution-symbol"><Building2 size={29} /></div>
              <span className="business-visual-word">UN LIEU<br />À VOUS.</span>
            </div>
            <div className="business-solution-content">
              <span className="business-solution-kicker"><span /> CY-RENT</span>
              <h3>Un appartement où l’on se sent déjà chez soi.</h3>
              <p>
                Une agence à l’écoute pour vous aider à découvrir des logements
                et organiser une visite à Lomé et autour.
              </p>
              <ul>
                <li><Check size={15} /> Des logements présentés avec transparence</li>
                <li><Check size={15} /> Un accompagnement humain et simple</li>
              </ul>
              <Link className="business-card-link" href="/cy-rent">Découvrir CY-rent <ArrowUpRight size={17} /></Link>
            </div>
          </article>
        </div>
      </section>

      <section className="business-vision" id="vision">
        <div className="business-vision-heading">
          <span className="business-eyebrow"><span /> Notre vision</span>
          <h2>Créer des liens utiles.<br /><em>Ouvrir de nouvelles possibilités.</em></h2>
        </div>
        <div className="business-vision-copy">
          <p>
            CY-BUSINESS est un groupe de services qui entreprend avec une conviction :
            les solutions les plus fortes sont celles qui partent des réalités du quotidien.
          </p>
          <a href="#solutions">Explorer nos activités <ArrowRight size={17} /></a>
        </div>
        <div className="business-values">
          <article><span><Handshake size={20} /></span><h3>La proximité</h3><p>À l’écoute des besoins des personnes et des communautés.</p></article>
          <article><span><ShieldCheck size={20} /></span><h3>La confiance</h3><p>Des parcours simples, avec des informations claires.</p></article>
          <article><span><Leaf size={20} /></span><h3>L’impact local</h3><p>Des services conçus pour répondre aux réalités d’ici.</p></article>
        </div>
      </section>

      <section className="business-contact">
        <span className="business-contact-icon"><Sparkles size={20} /></span>
        <div><span className="business-eyebrow">L’aventure continue</span><h2>Choisissez votre prochaine étape.</h2></div>
        <div className="business-contact-actions">
          <Link href="/cy-trade">CY-TRADE <ArrowUpRight size={16} /></Link>
          <Link href="/cy-rent">CY-rent <ArrowUpRight size={16} /></Link>
        </div>
        <span className="business-contact-decoration" aria-hidden="true">CY</span>
      </section>

      <footer className="business-footer">
        <Link className="business-wordmark" href="/" aria-label="CY-BUSINESS, accueil">
          <Image src="/cy-business-icone-1024.png" alt="" width={42} height={42} />
          <span className="business-brand-text">CY-BUSINESS</span>
        </Link>
        <span>Des services utiles. Des liens qui comptent.</span>
        <small>© {new Date().getFullYear()} CY-BUSINESS · Togo</small>
      </footer>
    </main>
  );
}
