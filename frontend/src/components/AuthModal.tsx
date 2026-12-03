import React, { useState } from 'react';
import { X, Lock, Mail, User, LogIn, UserPlus, LogOut, ShieldCheck } from 'lucide-react';
import { api, setStoredToken } from '../services/api';
import { UserProfile } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile | null;
  onAuthChange: (user: UserProfile | null) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, user, onAuthChange }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mode === 'login') {
        const res = await api.login(email, password);
        onAuthChange(res.user);
      } else {
        const res = await api.register(email, password, fullName);
        onAuthChange(res.user);
      }
      onClose();
    } catch (err: any) {
      setError(err.message || 'Erreur authentification');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setStoredToken(null);
    onAuthChange(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-4">
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="h-5 w-5 text-sky-600 dark:text-cyan-400" />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {user ? 'Mon Compte SmartTraffic AI' : mode === 'login' ? 'Connexion Compte' : 'Créer un Compte'}
            </h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-800 dark:hover:text-white p-1">
            <X className="h-4 w-4" />
          </button>
        </div>

        {user ? (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Nom complet :</span>
                <span className="font-bold text-slate-900 dark:text-white">{user.full_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Email :</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">{user.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Rôle :</span>
                <span className="px-2 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-cyan-400 font-bold">{user.role}</span>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center space-x-2 rounded-xl bg-rose-600 hover:bg-rose-500 py-2.5 text-xs font-bold text-white"
            >
              <LogOut className="h-4 w-4" />
              <span>Se déconnecter</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <p className="text-slate-500 dark:text-slate-400 text-[11px]">
              Connectez-vous pour synchroniser vos itinéraires favoris dans MongoDB. La carte et la navigation restent accessibles sans compte.
            </p>

            {mode === 'register' && (
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Nom complet</label>
                <div className="relative">
                  <User className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Karim El Idrissi"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-3 py-2 text-slate-900 dark:text-white outline-none focus:border-sky-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Email</label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nom@domaine.com"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-3 py-2 text-slate-900 dark:text-white outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Mot de passe (min 6 car.)</label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-3 py-2 text-slate-900 dark:text-white outline-none focus:border-sky-500"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 p-2.5 text-rose-600 dark:text-rose-300 font-semibold">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center space-x-2 rounded-xl bg-sky-600 hover:bg-sky-500 py-2.5 font-bold text-white shadow-md disabled:opacity-50"
            >
              {mode === 'login' ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
              <span>{loading ? 'Chargement...' : mode === 'login' ? 'Se connecter' : "S'inscrire"}</span>
            </button>

            <div className="text-center pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}
                className="text-sky-600 dark:text-cyan-400 font-semibold hover:underline"
              >
                {mode === 'login' ? "Pas encore de compte ? S'inscrire" : 'Déjà inscrit ? Se connecter'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
