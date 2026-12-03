/**
 * Coordonnées centroïdes officielles des 22 communes du Grand Casablanca
 * Extraites de `dataset/processed/communes_metadata.parquet`.
 */
export const CASABLANCA_COMMUNE_CENTROIDS: Record<string, { lat: number; lon: number }> = {
  'Ahl Laghlam': { lat: 33.5754, lon: -7.4846 },
  'Ain Chock': { lat: 33.5348, lon: -7.6181 },
  'Ain Sebaa': { lat: 33.6022, lon: -7.5390 },
  'Al Fida': { lat: 33.5656, lon: -7.5958 },
  'Al Idrissia': { lat: 33.5601, lon: -7.5849 },
  Anfa: { lat: 33.5804, lon: -7.6719 },
  'Assoukhour Assawda': { lat: 33.5930, lon: -7.5930 },
  'Ben Msick': { lat: 33.5426, lon: -7.5852 },
  'Bou Chentouf': { lat: 33.5564, lon: -7.6022 },
  Echchallalate: { lat: 33.6124, lon: -7.4382 },
  'El Maarif': { lat: 33.5635, lon: -7.6388 },
  'Hay Hassani': { lat: 33.5622, lon: -7.6639 },
  'Hay Mohammadi': { lat: 33.5807, lon: -7.5644 },
  Lissasfa: { lat: 33.5236, lon: -7.6660 },
  'Mers Sultan': { lat: 33.5718, lon: -7.6049 },
  'Moulay Rachid': { lat: 33.5528, lon: -7.5482 },
  'Moulay Youssef': { lat: 33.6029, lon: -7.6259 },
  'Sidi Belyout': { lat: 33.5897, lon: -7.6097 },
  'Sidi Bernoussi': { lat: 33.6128, lon: -7.5039 },
  'Sidi Maarouf': { lat: 33.4957, lon: -7.6430 },
  'Sidi Moumen': { lat: 33.5716, lon: -7.5177 },
  'Sidi Othmane': { lat: 33.5418, lon: -7.5619 }
};

export function getCommuneCentroid(commune: string): { lat: number; lon: number } {
  return CASABLANCA_COMMUNE_CENTROIDS[commune] || { lat: 33.5731, lon: -7.5898 };
}
