import React, { useState, useEffect } from 'react';
import { X, AlertTriangle, MapPin, Crosshair, Send } from 'lucide-react';
import { CitizenReportCreate } from '../types';
import { useGeolocation } from '../context/GeolocationContext';

interface CitizenReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (report: CitizenReportCreate) => Promise<void>;
  initialCoords?: { lat: number; lon: number } | null;
}

const REPORT_TYPES = [
  { id: 'ACCIDENT', label: 'Accident', emoji: '💥' },
  { id: 'JAM', label: 'Bouchon dense', emoji: '🚗' },
  { id: 'ROADWORKS', label: 'Travaux', emoji: '🚧' },
  { id: 'ROAD_CLOSED', label: 'Route bloquée', emoji: '⛔' },
  { id: 'POTHOLE', label: 'Nid-de-poule', emoji: '🕳️' },
  { id: 'FLOODING', label: 'Inondation', emoji: '🌊' },
  { id: 'BROKEN_VEHICLE', label: 'Véhicule en panne', emoji: '🚙' },
  { id: 'HAZARD', label: 'Danger chaussée', emoji: '⚠️' }
];

const SEVERITIES = [
  { id: 'LOW', label: 'Mineure', color: 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400' },
  { id: 'MEDIUM', label: 'Modérée', color: 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400' },
  { id: 'HIGH', label: 'Élevée', color: 'border-orange-500 bg-orange-500/10 text-orange-600 dark:text-orange-400' },
  { id: 'CRITICAL', label: 'Critique', color: 'border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400' }
];

export const CitizenReportModal: React.FC<CitizenReportModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialCoords
}) => {
  const { location, requestLocation, isLoading: isLocating } = useGeolocation();
  const [reportType, setReportType] = useState('ACCIDENT');
  const [severity, setSeverity] = useState('MEDIUM');
  const [roadName, setRoadName] = useState('Boulevard Zerktouni, Casablanca');
  const [description, setDescription] = useState('');
  const [lat, setLat] = useState<number>(33.5898);
  const [lon, setLon] = useState<number>(-7.6250);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialCoords) {
      setLat(initialCoords.lat);
      setLon(initialCoords.lon);
    } else if (location) {
      setLat(location.lat);
      setLon(location.lon);
    }
  }, [initialCoords, location, isOpen]);

  if (!isOpen) return null;

  const handleUseGps = async () => {
    const loc = location || (await requestLocation());
    if (loc) {
      setLat(Number(loc.lat.toFixed(6)));
      setLon(Number(loc.lon.toFixed(6)));
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit({
        report_type: reportType,
        severity,
        latitude: lat,
        longitude: lon,
        road_name: roadName.trim() || 'Axe urbain Casablanca',
        description: description.trim() || undefined
      });
      setDescription('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1300] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1427] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60">
          <div className="flex items-center space-x-2 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-5 w-5" />
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Signalement Citoyen Temps Réel
            </h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="p-5 space-y-4 overflow-y-auto text-xs">
          {/* Type d'événement */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-2">Type d'événement</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {REPORT_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReportType(t.id)}
                  className={`p-2 rounded-xl border text-left font-semibold transition-all flex items-center space-x-1.5 ${
                    reportType === t.id
                      ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300 ring-1 ring-sky-500'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span>{t.emoji}</span>
                  <span className="truncate">{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Gravité */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-2">Niveau de gravité</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SEVERITIES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSeverity(s.id)}
                  className={`py-2 px-2 rounded-xl border font-bold text-center transition-all ${
                    severity === s.id
                      ? s.color
                      : 'border-slate-200 dark:border-slate-800 text-slate-500'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Position GPS */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center space-x-1">
                <MapPin className="h-3.5 w-3.5 text-rose-500" />
                <span>Position GPS</span>
              </span>
              <button
                type="button"
                onClick={handleUseGps}
                disabled={isLocating}
                className="text-sky-600 dark:text-cyan-400 font-bold hover:underline flex items-center space-x-1"
              >
                <Crosshair className={`h-3 w-3 ${isLocating ? 'animate-spin' : ''}`} />
                <span>Ma position GPS</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.000001"
                value={lat}
                onChange={(e) => setLat(parseFloat(e.target.value) || 0)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                placeholder="Latitude"
              />
              <input
                type="number"
                step="0.000001"
                value={lon}
                onChange={(e) => setLon(parseFloat(e.target.value) || 0)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                placeholder="Longitude"
              />
            </div>
          </div>

          {/* Voie & Description */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Boulevard / Avenue / Quartier</label>
            <input
              type="text"
              value={roadName}
              onChange={(e) => setRoadName(e.target.value)}
              placeholder="Ex: Boulevard d'Anfa, Maârif..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500"
              required
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Détails complémentaires</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Voie de droite neutralisée, fort ralentissement..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold flex items-center space-x-1.5 shadow disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{submitting ? 'Publication...' : 'Diffuser en Direct'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
