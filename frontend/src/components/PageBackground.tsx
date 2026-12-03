import React, { useState } from 'react';
import { getPageBackground, BackgroundRole } from '../config/pageBackgrounds';

interface PageBackgroundProps {
  activeTab: string;
}

const ROLE_SCRIMS: Record<BackgroundRole, string> = {
  'hero-scrim':
    'bg-gradient-to-b from-slate-100/72 via-slate-50/58 to-slate-100/86 dark:from-[#060a14]/72 dark:via-[#060a14]/54 dark:to-[#060a14]/86',
  'editorial-scrim':
    'bg-gradient-to-b from-slate-100/76 via-slate-50/64 to-slate-100/88 dark:from-[#060a14]/76 dark:via-[#060a14]/60 dark:to-[#060a14]/88',
  'ambient-muted':
    'bg-gradient-to-b from-slate-100/82 via-slate-50/76 to-slate-100/90 dark:from-[#060a14]/82 dark:via-[#060a14]/74 dark:to-[#060a14]/90',
  'subtle-frame':
    'bg-gradient-to-b from-slate-100/80 via-slate-50/74 to-slate-100/90 dark:from-[#060a14]/80 dark:via-[#060a14]/72 dark:to-[#060a14]/90',
};

/**
 * Arrière-plan multicouche performant :
 *  - Couche 1 : Photographie de Casablanca en chargement différé (`loading="lazy"`)
 *  - Couche 2 : Voile dégradé adaptatif Dark/Light garantissant le contraste WCAG AA
 *  - Couche 3 : Le contenu applicatif reste rendu au-dessus (`z-10`)
 */
export const PageBackground: React.FC<PageBackgroundProps> = ({ activeTab }) => {
  const config = getPageBackground(activeTab);
  const [loadedSrcs, setLoadedSrcs] = useState<Record<string, boolean>>({});
  const isLoaded = Boolean(loadedSrcs[config.src]);

  const markLoaded = (src: string) => {
    setLoadedSrcs((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none fixed inset-0 z-0 overflow-hidden bg-[var(--bg-app)]"
    >
      {/* Couche 1 : Photographie Casablanca centrée/cadrée par format d'écran */}
      <img
        key={config.src}
        ref={(el) => {
          if (el?.complete && el.naturalWidth > 0) {
            markLoaded(config.src);
          }
        }}
        src={config.src}
        alt=""
        loading="lazy"
        decoding="async"
        onLoad={() => markLoaded(config.src)}
        className={`h-full w-full object-cover scale-[1.03] transition-opacity duration-500 motion-reduce:transition-none ${
          config.mobileObjectPosition
        } ${config.desktopObjectPosition} ${config.blurClass} ${
          isLoaded
            ? `${config.lightPhotoOpacityClass} ${config.darkPhotoOpacityClass}`
            : 'opacity-0'
        }`}
      />

      {/* Couche 2 : Voile contrasté adaptatif selon le rôle visuel de la page */}
      <div className={`absolute inset-0 transition-colors duration-300 ${ROLE_SCRIMS[config.role]}`} />

      {/* Vignette radiale douce pour recentrer l'attention sur les cartes & cartes géographiques */}
      <div
        className="
          absolute inset-0
          bg-[radial-gradient(ellipse_at_top_right,rgba(14,165,233,0.08),transparent_55%)]
          dark:bg-[radial-gradient(ellipse_at_top_right,rgba(6,182,212,0.10),transparent_55%)]
        "
      />
    </div>
  );
};
