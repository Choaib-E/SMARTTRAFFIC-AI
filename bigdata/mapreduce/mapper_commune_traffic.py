#!/usr/bin/env python3
"""
SmartTraffic AI — Hadoop MapReduce Mapper
Objectif : Calculer le nombre d'observations et accumuler la vitesse et le temps de trajet
par Commune et par Période Horaire (Créneaux de 4 heures ou par heure exacte).

Entrée (flux tabulaire CSV ou ligne formatée) :
commune_orig, hour, speed_kmh, travel_time_min, distance_km

Clé émise   : commune_orig \t hour
Valeur émise : 1 \t speed_kmh \t travel_time_min \t distance_km
"""

import sys

def run_mapper():
    for line in sys.stdin:
        line = line.strip()
        if not line or line.startswith("commune_orig") or line.startswith("COMMUNE"):
            # Ignorer l'en-tête
            continue

        parts = line.split(",")
        if len(parts) >= 4:
            try:
                commune = parts[0].strip()
                hour = int(parts[1].strip())
                speed = float(parts[2].strip())
                travel_time = float(parts[3].strip())
                distance = float(parts[4].strip()) if len(parts) >= 5 else 0.0

                # Clé : Commune \t Heure
                # Valeur : count (1) \t speed \t travel_time \t distance
                print(f"{commune}\t{hour:02d}\t1\t{speed:.2f}\t{travel_time:.2f}\t{distance:.2f}")
            except (ValueError, IndexError):
                continue

if __name__ == "__main__":
    run_mapper()
