"use client";

import Image from "next/image";
import { ImagePlus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";
import type { Database } from "../../types/database";

const IMAGE_BUCKET = "cy-rent-listings";
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const allowedImageTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

type RentListing = Database["public"]["Tables"]["cy_rent_listings"]["Row"];

export function RentListingsManager({ listings }: { listings: RentListing[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState("");

  async function addListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setSuccess("");

    const form = event.currentTarget;
    const values = new FormData(form);
    const title = String(values.get("title") ?? "").trim();
    const description = String(values.get("description") ?? "").trim();
    const location = String(values.get("location") ?? "").trim();
    const price = Number(values.get("price"));
    const image = values.get("image");

    if (title.length < 3 || description.length < 10 || location.length < 2) {
      setMessage("Renseignez un titre, une description d’au moins 10 caractères et un lieu.");
      return;
    }
    if (!Number.isSafeInteger(price) || price < 1) {
      setMessage("Le prix mensuel doit être un nombre entier positif en FCFA.");
      return;
    }
    if (!(image instanceof File) || image.size === 0) {
      setMessage("Choisissez une photo de l’appartement.");
      return;
    }
    if (!allowedImageTypes.has(image.type)) {
      setMessage("Utilisez une image au format JPG, PNG ou WEBP.");
      return;
    }
    if (image.size > MAX_IMAGE_SIZE) {
      setMessage("La photo ne doit pas dépasser 5 Mo.");
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      const extension = allowedImageTypes.get(image.type);
      if (!extension) {
        setMessage("Le format de cette image n’est pas pris en charge.");
        return;
      }

      const imagePath = `${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from(IMAGE_BUCKET)
        .upload(imagePath, image, { contentType: image.type, cacheControl: "3600", upsert: false });

      if (uploadError) {
        setMessage(`La photo n’a pas pu être envoyée : ${uploadError.message}`);
        return;
      }

      const imageUrl = supabase.storage.from(IMAGE_BUCKET).getPublicUrl(imagePath).data.publicUrl;
      const { error: insertError } = await supabase.from("cy_rent_listings").insert({
        title,
        description,
        location,
        price_fcfa: price,
        image_url: imageUrl,
        image_path: imagePath,
        is_published: true,
      });

      if (insertError) {
        const { error: cleanupError } = await supabase.storage.from(IMAGE_BUCKET).remove([imagePath]);
        const cleanupNote = cleanupError ? " La photo temporaire n’a pas pu être supprimée." : "";
        setMessage(`L’annonce n’a pas pu être enregistrée : ${insertError.message}.${cleanupNote}`);
        return;
      }

      form.reset();
      setSuccess("Le logement a été publié sur CY-rent.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Une erreur est survenue pendant l’enregistrement.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteListing(listing: RentListing) {
    if (!window.confirm(`Supprimer « ${listing.title} » ?`)) return;
    setMessage("");
    setSuccess("");
    setDeletingId(listing.id);

    try {
      const supabase = createClient();
      const { error: deleteError } = await supabase
        .from("cy_rent_listings")
        .delete()
        .eq("id", listing.id);

      if (deleteError) {
        setMessage(`L’annonce n’a pas pu être supprimée : ${deleteError.message}`);
        return;
      }

      const { error: imageError } = await supabase.storage.from(IMAGE_BUCKET).remove([listing.image_path]);
      setSuccess(imageError
        ? "Annonce supprimée. La photo n’a pas pu être supprimée du stockage."
        : "Annonce supprimée.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Une erreur est survenue pendant la suppression.");
    } finally {
      setDeletingId("");
    }
  }

  return (
    <>
      <section className="rent-admin-panel">
        <div className="rent-admin-panel-heading">
          <span className="rent-admin-icon"><ImagePlus size={19} /></span>
          <div><h2>Ajouter un logement</h2><p>Les annonces publiées seront visibles par tous les visiteurs.</p></div>
        </div>
        <form className="rent-admin-form" onSubmit={(event) => void addListing(event)}>
          <label>
            Titre du logement
            <input name="title" type="text" minLength={3} maxLength={100} placeholder="Ex. Appartement lumineux à Agoè" required />
          </label>
          <label>
            Description
            <textarea name="description" rows={4} minLength={10} maxLength={1200} placeholder="Décrivez les pièces, les équipements et les atouts du logement." required />
          </label>
          <div className="rent-admin-form-row">
            <label>
              Lieu
              <input name="location" type="text" minLength={2} maxLength={120} placeholder="Ex. Agoè, Lomé" required />
            </label>
            <label>
              Loyer mensuel (FCFA)
              <input name="price" type="number" min={1} step={1} inputMode="numeric" placeholder="180000" required />
            </label>
          </div>
          <label>
            Photo (JPG, PNG ou WEBP · 5 Mo maximum)
            <input name="image" type="file" accept="image/jpeg,image/png,image/webp" required />
          </label>
          {message && <p className="rent-admin-message" role="alert">{message}</p>}
          {success && <p className="rent-admin-success" role="status">{success}</p>}
          <button className="rent-admin-submit" type="submit" disabled={busy}>
            {busy ? "Publication en cours…" : "Publier le logement"}
          </button>
        </form>
      </section>

      <section className="rent-admin-list">
        <div className="rent-admin-list-heading">
          <h2>Logements publiés</h2>
          <span>{listings.length}</span>
        </div>
        {listings.length === 0 ? (
          <p className="rent-admin-empty">Aucune annonce pour le moment. Ajoutez votre premier logement ci-dessus.</p>
        ) : (
          listings.map((listing) => (
            <article className="rent-admin-listing" key={listing.id}>
              <Image src={listing.image_url} alt="" width={164} height={140} unoptimized />
              <div className="rent-admin-listing-info">
                <strong>{listing.title}</strong>
                <span>{listing.location}</span>
                <small>{new Intl.NumberFormat("fr-FR").format(listing.price_fcfa)} F / mois</small>
              </div>
              <button
                className="rent-admin-delete"
                type="button"
                onClick={() => void deleteListing(listing)}
                disabled={Boolean(deletingId)}
                aria-label={`Supprimer ${listing.title}`}
              >
                <Trash2 size={17} />{deletingId === listing.id ? "Suppression…" : "Supprimer"}
              </button>
            </article>
          ))
        )}
      </section>
    </>
  );
}
