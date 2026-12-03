#!/usr/bin/env python3
"""
SmartTraffic AI — Hadoop MapReduce Reducer
Phase de Shuffle & Sort préalable effectuée par le framework Hadoop MapReduce :
Toutes les lignes ayant la même clé (commune \t heure) arrivent consécutivement au Reducer.

Sortie émise :
commune \t hour \t total_observations \t avg_speed_kmh \t avg_travel_time_min \t avg_distance_km
"""

import sys

def run_reducer():
    current_key = None
    total_count = 0
    total_speed = 0.0
    total_time = 0.0
    total_dist = 0.0

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue

        parts = line.split("\t")
        if len(parts) < 6:
            continue

        commune = parts[0]
        hour = parts[1]
        key = f"{commune}\t{hour}"

        try:
            count = int(parts[2])
            speed = float(parts[3])
            travel_time = float(parts[4])
            distance = float(parts[5])
        except ValueError:
            continue

        if current_key == key:
            total_count += count
            total_speed += speed
            total_time += travel_time
            total_dist += distance
        else:
            if current_key is not None and total_count > 0:
                avg_speed = total_speed / total_count
                avg_time = total_time / total_count
                avg_dist = total_dist / total_count
                print(f"{current_key}\t{total_count}\t{avg_speed:.2f}\t{avg_time:.2f}\t{avg_dist:.2f}")

            current_key = key
            total_count = count
            total_speed = speed
            total_time = travel_time
            total_dist = distance

    # Émission de la dernière clé
    if current_key is not None and total_count > 0:
        avg_speed = total_speed / total_count
        avg_time = total_time / total_count
        avg_dist = total_dist / total_count
        print(f"{current_key}\t{total_count}\t{avg_speed:.2f}\t{avg_time:.2f}\t{avg_dist:.2f}")

if __name__ == "__main__":
    run_reducer()
