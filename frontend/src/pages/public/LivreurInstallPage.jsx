import { useMemo } from "react";
import { Download, Smartphone, ShieldCheck } from "lucide-react";

const APK_ARM64_URL =
  import.meta.env.VITE_LIVREUR_APK_URL || "/downloads/SPIRIT-LIVRAISON-arm64-v8a.apk";

const LOGO_SRC = "/branding/spirit-livraison-logo.jpg";
const ICON_SRC = "/branding/spirit-livraison-icon.jpg";

/** Palette alignée sur SPIRIT-LIVRAISON (or métallique · noir). */
const GOLD = "#C9A227";
const GOLD_LIGHT = "#E5C76B";
const GOLD_DARK = "#8B6914";
const INK = "#0D0D0D";
const INK_SOFT = "#1A1A1A";

/**
 * Page publique d’installation de l’app mobile livreur (SPIRIT-LIVRAISON).
 * Route : /livreur (avant le catch-all /:storeCode).
 */
export default function LivreurInstallPage() {
  const steps = useMemo(
    () => [
      {
        icon: Download,
        title: "Télécharger l’application",
        text: "Appuyez sur le bouton doré. Le fichier doit se nommer SPIRIT-LIVRAISON-arm64-v8a.apk (pas .zip).",
      },
      {
        icon: Smartphone,
        title: "Ouvrir SPIRIT-LIVRAISON",
        text: "Ouvrez l’application une fois l’installation terminée.",
      },
      {
        icon: ShieldCheck,
        title: "Se connecter",
        text: "Utilisez l’identifiant et le mot de passe livreur fournis par votre responsable.",
      },
    ],
    [],
  );

  return (
    <div
      className="min-h-screen text-white"
      style={{
        background: `linear-gradient(165deg, ${INK} 0%, ${INK_SOFT} 42%, #111111 100%)`,
      }}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div
          className="absolute -top-24 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full opacity-20 blur-3xl"
          style={{ background: GOLD }}
        />
      </div>

      <div className="relative mx-auto max-w-lg px-5 py-10 sm:py-14">
        <header className="text-center">
          <div
            className="mx-auto mb-6 inline-flex items-center justify-center rounded-2xl px-5 py-4"
            style={{
              background: INK,
              border: `1px solid ${GOLD}55`,
              boxShadow: `0 8px 32px ${GOLD}22`,
            }}
          >
            <img
              src={LOGO_SRC}
              alt="SPIRIT-LIVRAISON"
              className="h-14 w-auto max-w-[min(100%,300px)] object-contain sm:h-[4.5rem]"
            />
          </div>

          <h1
            className="text-2xl font-extrabold tracking-wide sm:text-3xl"
            style={{ color: GOLD_LIGHT }}
          >
            Application livreur
          </h1>
          <p className="mt-2 text-sm text-gray-400 sm:text-base">
            Recevez et gérez vos courses de livraison en temps réel.
          </p>
        </header>

        <div
          className="mt-8 flex items-center justify-center gap-3 rounded-xl px-4 py-3"
          style={{ background: INK_SOFT, border: `1px solid ${GOLD}33` }}
        >
          <img
            src={ICON_SRC}
            alt=""
            className="h-12 w-12 shrink-0 rounded-xl object-contain"
            aria-hidden
          />
          <div className="text-left">
            <p className="text-sm font-semibold" style={{ color: GOLD_LIGHT }}>
              SPIRIT-LIVRAISON
            </p>
            <p className="text-xs text-gray-500">Application Android pour livreurs</p>
          </div>
        </div>

        <a
          href={APK_ARM64_URL}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-4 text-center text-base font-bold shadow-lg transition hover:brightness-110"
          style={{
            background: `linear-gradient(135deg, ${GOLD} 0%, ${GOLD_DARK} 100%)`,
            color: INK,
            boxShadow: `0 4px 24px ${GOLD}44`,
          }}
        >
          <Download className="h-5 w-5" />
          Télécharger l’application Android
        </a>
        <p className="mt-2 text-center text-xs text-gray-500">
          Fichier ~34 Mo · SPIRIT-LIVRAISON-arm64-v8a.apk
        </p>

        <ol className="mt-10 space-y-4">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <li
                key={step.title}
                className="flex gap-4 rounded-xl p-4"
                style={{
                  background: INK_SOFT,
                  border: `1px solid ${GOLD}22`,
                }}
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold"
                  style={{ background: `${GOLD}22`, color: GOLD_LIGHT }}
                >
                  {index + 1}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4" style={{ color: GOLD }} />
                    <h2 className="font-semibold text-gray-100">{step.title}</h2>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-gray-400">{step.text}</p>
                </div>
              </li>
            );
          })}
        </ol>

        <section
          className="mt-6 rounded-xl p-4 text-sm"
          style={{
            background: `${GOLD}08`,
            border: `1px dashed ${GOLD}33`,
            color: "#9CA3AF",
          }}
        >
          <p className="font-semibold" style={{ color: GOLD_LIGHT }}>
            Le fichier est en .zip ou .apk.zip ?
          </p>
          <ol className="mt-2 list-inside list-decimal space-y-2 text-xs leading-relaxed">
            <li>
              Ouvrez <strong className="text-gray-300">Fichiers</strong> ou{" "}
              <strong className="text-gray-300">Téléchargements</strong> sur le téléphone.
            </li>
            <li>
              Renommez le fichier : supprimez <code className="text-gray-300">.zip</code> à la fin
              pour obtenir <code className="text-gray-300">SPIRIT-LIVRAISON-arm64-v8a.apk</code>.
            </li>
            <li>
              Appuyez sur le fichier <code className="text-gray-300">.apk</code> →{" "}
              <strong className="text-gray-300">Installer</strong>. Autorisez « sources inconnues »
              si Android le demande.
            </li>
            <li>
              Si une ancienne version était installée, désinstallez-la d’abord (Paramètres →
              Applications).
            </li>
          </ol>
        </section>

        <section
          className="mt-6 rounded-xl p-4 text-sm"
          style={{
            background: `${GOLD}08`,
            border: `1px dashed ${GOLD}33`,
            color: "#9CA3AF",
          }}
        >
          <p className="font-semibold" style={{ color: GOLD_LIGHT }}>
            Problème de connexion ?
          </p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-xs leading-relaxed">
            <li>Vérifiez votre connexion Internet (Wi‑Fi ou données mobiles).</li>
            <li>Utilisez bien le compte livreur (pas le compte client boutique).</li>
            <li>Si l’erreur persiste, contactez votre administrateur.</li>
          </ul>
        </section>

        <p className="mt-8 text-center text-xs text-gray-500">
          Version web livreur (PWA) :{" "}
          <a href="/login" className="underline" style={{ color: GOLD }}>
                        connexion du personnel
          </a>
        </p>
      </div>
    </div>
  );
}
