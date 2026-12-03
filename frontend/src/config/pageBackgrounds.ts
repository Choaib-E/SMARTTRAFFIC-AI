export type BackgroundRole = 'hero-scrim' | 'editorial-scrim' | 'ambient-muted' | 'subtle-frame';

export interface PageBackgroundConfig {
  id: string;
  src: string;
  alt: string;
  caption: string;
  role: BackgroundRole;
  /** Desktop focal alignment (Tailwind object-* class) */
  desktopObjectPosition: string;
  /** Mobile vertical focal alignment (Tailwind object-* class) */
  mobileObjectPosition: string;
  /** Subtle blur on lower-resolution photos so 1440p/1920p displays look editorial without pixelation */
  blurClass: string;
  /** Photo base opacity in Dark Mode (before gradient scrim) */
  darkPhotoOpacityClass: string;
  /** Photo base opacity in Light Mode (before gradient scrim) */
  lightPhotoOpacityClass: string;
}

/**
 * Mapping centralisé des arrière-plans Casablanca par module.
 * Utilise uniquement les photographies propres et libres de filigranes du dossier `/images`.
 * (`image3.jpg` et `image10.jpg` contiennent des filigranes tiers et sont volontairement exclus des fonds principaux.)
 */
export const PAGE_BACKGROUNDS: Record<string, PageBackgroundConfig> = {
  dashboard: {
    id: 'dashboard',
    src: '/images/image1.avif',
    alt: 'Panorama aérien de Casablanca avec la Mosquée Hassan II et le littoral Atlantique',
    caption: 'Casablanca • Mosquée Hassan II & Littoral',
    role: 'hero-scrim',
    desktopObjectPosition: 'md:object-[center_35%]',
    mobileObjectPosition: 'object-[32%_center]',
    blurClass: 'blur-[1px]',
    darkPhotoOpacityClass: 'dark:opacity-35',
    lightPhotoOpacityClass: 'opacity-25',
  },
  digitaltwin: {
    id: 'digitaltwin',
    src: '/images/image8.jpg',
    alt: 'Vue panoramique urbaine de Casablanca vers l’océan Atlantique',
    caption: 'Casablanca • Vue Urbaine Panoramique',
    role: 'subtle-frame',
    desktopObjectPosition: 'md:object-center',
    mobileObjectPosition: 'object-center',
    blurClass: 'blur-[5px]',
    darkPhotoOpacityClass: 'dark:opacity-15',
    lightPhotoOpacityClass: 'opacity-10',
  },
  simulator: {
    id: 'simulator',
    src: '/images/image7.jpg',
    alt: 'Boulevard Mohammed V à Casablanca avec lignes de tramway à l’heure dorée',
    caption: 'Casablanca • Boulevard Mohammed V & Tramway',
    role: 'editorial-scrim',
    desktopObjectPosition: 'md:object-center',
    mobileObjectPosition: 'object-[45%_center]',
    blurClass: 'blur-[3px]',
    darkPhotoOpacityClass: 'dark:opacity-28',
    lightPhotoOpacityClass: 'opacity-20',
  },
  heatmap: {
    id: 'heatmap',
    src: '/images/image12.jpg',
    alt: 'Arche illuminée et flux urbain en soirée à Casablanca',
    caption: 'Casablanca • Illumination Nocturne',
    role: 'editorial-scrim',
    desktopObjectPosition: 'md:object-center',
    mobileObjectPosition: 'object-center',
    blurClass: 'blur-[4px]',
    darkPhotoOpacityClass: 'dark:opacity-26',
    lightPhotoOpacityClass: 'opacity-16',
  },
  predictions: {
    id: 'predictions',
    src: '/images/image5.jpg',
    alt: 'Horizon doré du centre d’affaires et des tours de Casablanca au coucher du soleil',
    caption: 'Casablanca • Horizon Centre-Ville',
    role: 'editorial-scrim',
    desktopObjectPosition: 'md:object-center',
    mobileObjectPosition: 'object-[60%_center]',
    blurClass: 'blur-[3px]',
    darkPhotoOpacityClass: 'dark:opacity-30',
    lightPhotoOpacityClass: 'opacity-20',
  },
  routes: {
    id: 'routes',
    src: '/images/image4.jpg',
    alt: 'Place des Nations Unies et pôle multimodal du Tramway à Casablanca',
    caption: 'Casablanca • Place des Nations Unies',
    role: 'subtle-frame',
    desktopObjectPosition: 'md:object-[center_45%]',
    mobileObjectPosition: 'object-[55%_center]',
    blurClass: 'blur-[4px]',
    darkPhotoOpacityClass: 'dark:opacity-22',
    lightPhotoOpacityClass: 'opacity-15',
  },
  smartcity: {
    id: 'smartcity',
    src: '/images/image8.jpg',
    alt: 'Panorama des quartiers centraux de Casablanca vers la côte',
    caption: 'Casablanca • Territoire & Quartiers',
    role: 'editorial-scrim',
    desktopObjectPosition: 'md:object-center',
    mobileObjectPosition: 'object-[48%_center]',
    blurClass: 'blur-[3px]',
    darkPhotoOpacityClass: 'dark:opacity-28',
    lightPhotoOpacityClass: 'opacity-18',
  },
  analytics: {
    id: 'analytics',
    src: '/images/image6.jpg',
    alt: 'Arcades architecturales du quartier Habous à Casablanca',
    caption: 'Casablanca • Quartier Habous',
    role: 'ambient-muted',
    desktopObjectPosition: 'md:object-center',
    mobileObjectPosition: 'object-center',
    blurClass: 'blur-[6px]',
    darkPhotoOpacityClass: 'dark:opacity-18',
    lightPhotoOpacityClass: 'opacity-12',
  },
  mlops: {
    id: 'mlops',
    src: '/images/image9.jpg',
    alt: 'Cour intérieure symétrique de la Mahkama du Pacha à Casablanca',
    caption: 'Casablanca • Mahkama du Pacha',
    role: 'ambient-muted',
    desktopObjectPosition: 'md:object-center',
    mobileObjectPosition: 'object-center',
    blurClass: 'blur-[5px]',
    darkPhotoOpacityClass: 'dark:opacity-20',
    lightPhotoOpacityClass: 'opacity-14',
  },
  bigdata: {
    id: 'bigdata',
    src: '/images/image11.jpg',
    alt: 'Patio et colonnades symétriques à Casablanca',
    caption: 'Casablanca • Architecture Structurée',
    role: 'ambient-muted',
    desktopObjectPosition: 'md:object-center',
    mobileObjectPosition: 'object-center',
    blurClass: 'blur-[5px]',
    darkPhotoOpacityClass: 'dark:opacity-20',
    lightPhotoOpacityClass: 'opacity-14',
  },
  map: {
    id: 'map',
    src: '/images/image1.avif',
    alt: 'Vue côtière de Casablanca et Mosquée Hassan II',
    caption: 'Casablanca • Grand Littoral',
    role: 'subtle-frame',
    desktopObjectPosition: 'md:object-center',
    mobileObjectPosition: 'object-[35%_center]',
    blurClass: 'blur-[4px]',
    darkPhotoOpacityClass: 'dark:opacity-14',
    lightPhotoOpacityClass: 'opacity-10',
  },
  admin: {
    id: 'admin',
    src: '/images/image2.jpg',
    alt: 'Toits de l’ancienne Médina dominant la Mosquée Hassan II à Casablanca',
    caption: 'Casablanca • Ancienne Médina & Littoral',
    role: 'editorial-scrim',
    desktopObjectPosition: 'md:object-[center_35%]',
    mobileObjectPosition: 'object-[40%_35%]',
    blurClass: 'blur-[3px]',
    darkPhotoOpacityClass: 'dark:opacity-26',
    lightPhotoOpacityClass: 'opacity-18',
  },
};

export function getPageBackground(tabId: string): PageBackgroundConfig {
  return PAGE_BACKGROUNDS[tabId] || PAGE_BACKGROUNDS.dashboard;
}
