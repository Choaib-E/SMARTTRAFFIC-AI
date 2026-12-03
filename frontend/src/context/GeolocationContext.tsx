import React, { createContext, useContext, useState, useEffect } from 'react';

export interface UserLocation {
  lat: number;
  lon: number;
  accuracy: number;
  timestamp: number;
  nearestCommune?: string;
  isInsideCasablanca: boolean;
}

interface GeolocationContextType {
  location: UserLocation | null;
  isLoading: boolean;
  error: string | null;
  requestLocation: () => Promise<UserLocation | null>;
  clearLocation: () => void;
}

const CASABLANCA_BOUNDS = {
  minLat: 33.40,
  maxLat: 33.72,
  minLon: -7.78,
  maxLon: -7.35
};

const CASABLANCA_COMMUNES_CENTERS = [
  { name: "Anfa", lat: 33.5836, lon: -7.6412 },
  { name: "El Maarif", lat: 33.5693, lon: -7.6442 },
  { name: "Sidi Belyout", lat: 33.5848, lon: -7.6095 },
  { name: "Ain Sebaa", lat: 33.6063, lon: -7.5271 },
  { name: "Hay Mohammadi", lat: 33.5772, lon: -7.5668 },
  { name: "Sidi Moumen", lat: 33.5677, lon: -7.5384 },
  { name: "Ain Chock", lat: 33.5234, lon: -7.6274 },
  { name: "Hay Hassani", lat: 33.5618, lon: -7.6475 },
  { name: "Moulay Rachid", lat: 33.5496, lon: -7.5363 },
  { name: "Sidi Othmane", lat: 33.5400, lon: -7.5666 },
  { name: "Ben Msick", lat: 33.5428, lon: -7.5929 },
  { name: "Bou Chentouf", lat: 33.5526, lon: -7.5981 },
  { name: "Al Fida", lat: 33.5701, lon: -7.5981 },
  { name: "Al Idrissia", lat: 33.5601, lon: -7.5760 },
  { name: "Mers Sultan", lat: 33.5740, lon: -7.6057 },
  { name: "Assoukhour Assawda", lat: 33.6074, lon: -7.5948 },
  { name: "Sidi Bernoussi", lat: 33.5968, lon: -7.4910 },
  { name: "Ahl Laghlam", lat: 33.5757, lon: -7.4903 },
  { name: "Echchallalate", lat: 33.5697, lon: -7.3953 },
  { name: "Sidi Maarouf", lat: 33.4857, lon: -7.6334 },
  { name: "Lissasfa", lat: 33.5175, lon: -7.6810 },
  { name: "Moulay Youssef", lat: 33.5996, lon: -7.6344 }
];

function findNearestCommune(lat: number, lon: number): string {
  let closest = CASABLANCA_COMMUNES_CENTERS[0].name;
  let minDist = Infinity;
  for (const c of CASABLANCA_COMMUNES_CENTERS) {
    const d = Math.hypot(lat - c.lat, lon - c.lon);
    if (d < minDist) {
      minDist = d;
      closest = c.name;
    }
  }
  return closest;
}

const GeolocationContext = createContext<GeolocationContextType | undefined>(undefined);

export const GeolocationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestLocation = (): Promise<UserLocation | null> => {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !navigator.geolocation) {
        setError("La géolocalisation n'est pas supportée par votre navigateur.");
        resolve(null);
        return;
      }

      setIsLoading(true);
      setError(null);

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const lat = position.coords.latitude;
          const lon = position.coords.longitude;
          const accuracy = position.coords.accuracy;

          const isInside = 
            lat >= CASABLANCA_BOUNDS.minLat &&
            lat <= CASABLANCA_BOUNDS.maxLat &&
            lon >= CASABLANCA_BOUNDS.minLon &&
            lon <= CASABLANCA_BOUNDS.maxLon;

          const nearest = isInside ? findNearestCommune(lat, lon) : undefined;

          const loc: UserLocation = {
            lat,
            lon,
            accuracy,
            timestamp: position.timestamp,
            nearestCommune: nearest,
            isInsideCasablanca: isInside
          };

          setLocation(loc);
          setIsLoading(false);
          resolve(loc);
        },
        (err) => {
          setIsLoading(false);
          let msg = "Impossible d'accéder à votre position.";
          switch (err.code) {
            case err.PERMISSION_DENIED:
              msg = "Autorisation d'accès à la position refusée par l'utilisateur.";
              break;
            case err.POSITION_UNAVAILABLE:
              msg = "Signal GPS ou position indisponible.";
              break;
            case err.TIMEOUT:
              msg = "Délai d'attente de la géolocalisation dépassé.";
              break;
          }
          setError(msg);
          resolve(null);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 30000
        }
      );
    });
  };

  const clearLocation = () => {
    setLocation(null);
    setError(null);
  };

  return (
    <GeolocationContext.Provider value={{ location, isLoading, error, requestLocation, clearLocation }}>
      {children}
    </GeolocationContext.Provider>
  );
};

export const useGeolocation = (): GeolocationContextType => {
  const context = useContext(GeolocationContext);
  if (!context) {
    throw new Error('useGeolocation must be used within a GeolocationProvider');
  }
  return context;
};
