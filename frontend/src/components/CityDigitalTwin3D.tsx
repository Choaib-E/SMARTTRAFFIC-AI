import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  TrafficSegment,
  IncidentItem,
  TransitNetwork,
  CitizenReportItem,
  ParkingItem,
  RoadRiskSegment
} from '../types';

import {
  projectToScene,
  type TwinVisualMode,
  type TwinCameraTarget,
  type TwinSelectionEvent
} from '../config/twinProjection';
export type { TwinVisualMode, TwinCameraTarget, TwinSelectionEvent };

interface CityDigitalTwin3DProps {
  segments: TrafficSegment[];
  incidents?: IncidentItem[];
  citizenReports?: CitizenReportItem[];
  transit?: TransitNetwork | null;
  parkings?: ParkingItem[];
  roadRisks?: RoadRiskSegment[];
  airQualityAqi?: number | null;
  mode: TwinVisualMode;
  viewDimension: '3d' | '2d';
  cameraPreset?: TwinCameraTarget | null;
  resetSignal?: number;
  isPlaying?: boolean;
  speedMultiplier?: number;
  detourPolylines?: [number, number][][];
  autoRotate?: boolean;
  heightClass?: string;
  onSelectEntity?: (sel: TwinSelectionEvent | null) => void;
}

// Projection géodésique centrée sur Casablanca importée depuis config/twinProjection.ts

function hasWebGLSupport(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

function getRoadColorHex(
  seg: TrafficSegment,
  mode: TwinVisualMode,
  riskMap: Map<string, RoadRiskSegment>,
  aqi: number | null | undefined
): number {
  if (seg.road_closure) return 0xef4444;

  switch (mode) {
    case 'average_speed': {
      if (seg.current_speed_kmh >= 48) return 0x00f0ff;
      if (seg.current_speed_kmh >= 32) return 0x3b82f6;
      if (seg.current_speed_kmh >= 20) return 0xf59e0b;
      return 0xf43f5e;
    }
    case 'traffic_density':
    case 'congestion': {
      if (seg.congestion_ratio >= 0.55) return 0xef4444;
      if (seg.congestion_ratio >= 0.35) return 0xf97316;
      if (seg.congestion_ratio >= 0.18) return 0xfbbf24;
      return 0x10b981;
    }
    case 'accident_risk': {
      const r = riskMap.get(seg.road_name);
      const score = r?.risk_index ?? seg.congestion_ratio * 65;
      if (score >= 60) return 0xf43f5e;
      if (score >= 35) return 0xf97316;
      return 0x22c55e;
    }
    case 'air_quality': {
      const aqiVal = aqi ?? 30;
      if (aqiVal > 60) return 0xf43f5e;
      if (aqiVal > 40) return 0xf59e0b;
      if (seg.congestion_ratio > 0.45) return 0xf59e0b;
      return 0x06b6d4;
    }
    case 'predicted_traffic': {
      if (seg.congestion_level === 'CRITICAL') return 0xe879f9;
      if (seg.congestion_level === 'HEAVY') return 0xa855f7;
      if (seg.congestion_level === 'MODERATE') return 0x6366f1;
      return 0x38bdf8;
    }
    case 'public_transport':
    case 'parking':
      return 0x334155;
    case 'live_traffic':
    default: {
      if (seg.congestion_level === 'CRITICAL' || seg.congestion_ratio >= 0.6) return 0xef4444;
      if (seg.congestion_level === 'HEAVY' || seg.congestion_ratio >= 0.4) return 0xf97316;
      if (seg.congestion_level === 'MODERATE' || seg.congestion_ratio >= 0.22) return 0x38bdf8;
      return 0x10b981;
    }
  }
}

export const CityDigitalTwin3D: React.FC<CityDigitalTwin3DProps> = ({
  segments,
  incidents = [],
  citizenReports = [],
  transit,
  parkings = [],
  roadRisks = [],
  airQualityAqi,
  mode,
  viewDimension,
  cameraPreset,
  resetSignal = 0,
  isPlaying = true,
  speedMultiplier = 1,
  detourPolylines = [],
  autoRotate = false,
  heightClass = 'h-[580px]',
  onSelectEntity
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglReady] = useState<boolean>(() => hasWebGLSupport());

  // Mutable refs accessed cleanly inside requestAnimationFrame without resetting the WebGL context
  const playRef = useRef(isPlaying);
  const speedRef = useRef(speedMultiplier);
  const autoRotateRef = useRef(autoRotate);
  const selectCbRef = useRef(onSelectEntity);
  const cameraTargetDesiredRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  playRef.current = isPlaying;
  speedRef.current = speedMultiplier;
  autoRotateRef.current = autoRotate;
  selectCbRef.current = onSelectEntity;

  // WebGL Refs
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const vehicleMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const pulseMeshesRef = useRef<THREE.Mesh[]>([]);
  const pickablesRef = useRef<THREE.Object3D[]>([]);

  interface VehicleTrack {
    pts: THREE.Vector3[];
    progress: number;
    speedUnitsPerSec: number;
    color: THREE.Color;
    stopped: boolean;
  }
  const vehiclesRef = useRef<VehicleTrack[]>([]);

  // Initialize WebGL Scene once
  useEffect(() => {
    if (!webglReady || !mountRef.current) return;
    const container = mountRef.current;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 560;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050914);
    scene.fog = new THREE.FogExp2(0x050914, 0.0026);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 900);
    camera.position.set(0, 72, 92);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.minDistance = 12;
    controls.maxDistance = 260;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // Urban command center lighting
    const ambient = new THREE.AmbientLight(0x94a3b8, 0.85);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0x38bdf8, 1.3);
    keyLight.position.set(60, 120, 40);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x8b5cf6, 0.7);
    rimLight.position.set(-70, 50, -60);
    scene.add(rimLight);

    // Base grid & ground plane
    const groundGeo = new THREE.PlaneGeometry(520, 520);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x060b18,
      roughness: 0.92,
      metalness: 0.15
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.25;
    scene.add(ground);

    const grid = new THREE.GridHelper(340, 46, 0x0e3a5c, 0x0b1930);
    grid.position.y = -0.15;
    scene.add(grid);

    // Atlantic Coastline subtle glow band on North-West Casablanca edge
    const coastPts = [
      new THREE.Vector3(-120, 0.02, -45),
      new THREE.Vector3(-60, 0.02, -32),
      new THREE.Vector3(-15, 0.02, -38),
      new THREE.Vector3(45, 0.02, -55),
      new THREE.Vector3(120, 0.02, -62)
    ];
    const coastCurve = new THREE.CatmullRomCurve3(coastPts);
    const coastTube = new THREE.Mesh(
      new THREE.TubeGeometry(coastCurve, 40, 0.45, 6, false),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.35 })
    );
    scene.add(coastTube);

    // Stylized urban architectural blocks around Casablanca central districts (deterministic pseudo-grid)
    const blockCount = 190;
    const blockGeo = new THREE.BoxGeometry(1, 1, 1);
    const blockMat = new THREE.MeshStandardMaterial({
      color: 0x0d172e,
      emissive: 0x07142b,
      roughness: 0.75,
      metalness: 0.35,
      transparent: true,
      opacity: 0.78
    });
    const blocks = new THREE.InstancedMesh(blockGeo, blockMat, blockCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < blockCount; i++) {
      // Deterministic Golden Angle spiral clustering denser near downtown/Anfa/Maarif
      const angle = i * 2.39996;
      const radius = 5 + Math.sqrt(i) * 5.2;
      const bx = Math.cos(angle) * radius;
      const bz = Math.sin(angle) * radius * 0.78 - 2;
      // Avoid placing blocks on Atlantic ocean (far north-west negative z < -42)
      const safeZ = Math.max(bz, -36);
      const h = 1.2 + ((i * 17) % 9) * (radius < 34 ? 0.65 : 0.28);
      const w = 1.8 + ((i * 7) % 3) * 0.9;
      dummy.position.set(bx, h / 2 - 0.15, safeZ);
      dummy.scale.set(w, h, w);
      dummy.rotation.y = (i % 5) * 0.3;
      dummy.updateMatrix();
      blocks.setMatrixAt(i, dummy.matrix);
    }
    blocks.instanceMatrix.needsUpdate = true;
    scene.add(blocks);

    // Dynamic group cleared/rebuilt on state updates
    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    dynamicGroupRef.current = dynamicGroup;

    // Instanced moving vehicle markers (reused smoothly across animations)
    const maxVehicles = 260;
    const vehGeo = new THREE.BoxGeometry(0.65, 0.38, 1.35);
    const vehMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const vehInstanced = new THREE.InstancedMesh(vehGeo, vehMat, maxVehicles);
    vehInstanced.count = 0;
    scene.add(vehInstanced);
    vehicleMeshRef.current = vehInstanced;

    // Raycaster pointer selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      // Ignore camera drags
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickablesRef.current, false);
      if (hits.length > 0 && hits[0].object.userData?.selection) {
        selectCbRef.current?.(hits[0].object.userData.selection as TwinSelectionEvent);
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop
    let animId = 0;
    let lastTime = performance.now();
    const vDummy = new THREE.Object3D();
    const lookTarget = new THREE.Vector3();

    const animate = (now: number) => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      // Smooth camera tween
      const desired = cameraTargetDesiredRef.current;
      if (desired) {
        camera.position.lerp(desired.pos, 0.08);
        controls.target.lerp(desired.target, 0.08);
        if (camera.position.distanceTo(desired.pos) < 0.35) {
          cameraTargetDesiredRef.current = null;
        }
      }

      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = 0.55;
      controls.update();

      // Animate vehicles along real OSM road polylines
      const tracks = vehiclesRef.current;
      if (vehInstanced && tracks.length > 0) {
        const count = Math.min(tracks.length, maxVehicles);
        vehInstanced.count = count;
        const mult = playRef.current ? speedRef.current : 0;

        for (let i = 0; i < count; i++) {
          const t = tracks[i];
          if (!t.stopped && mult > 0) {
            t.progress = (t.progress + t.speedUnitsPerSec * mult * dt) % 1;
          }
          const segFloat = t.progress * (t.pts.length - 1);
          const idx = Math.min(Math.floor(segFloat), t.pts.length - 2);
          const frac = segFloat - idx;
          const pA = t.pts[idx];
          const pB = t.pts[idx + 1];

          vDummy.position.lerpVectors(pA, pB, frac);
          vDummy.position.y += 0.36;
          lookTarget.copy(pB);
          lookTarget.y = vDummy.position.y;
          vDummy.lookAt(lookTarget);
          vDummy.updateMatrix();
          vehInstanced.setMatrixAt(i, vDummy.matrix);
          vehInstanced.setColorAt(i, t.color);
        }
        vehInstanced.instanceMatrix.needsUpdate = true;
        if (vehInstanced.instanceColor) vehInstanced.instanceColor.needsUpdate = true;
      } else if (vehInstanced) {
        vehInstanced.count = 0;
      }

      // Pulse incident & parking beacons
      const pulseScale = 1 + Math.sin(now * 0.005) * 0.28;
      pulseMeshesRef.current.forEach((m) => {
        m.scale.set(pulseScale, 1, pulseScale);
      });

      renderer.render(scene, camera);
    };

    animId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      blockGeo.dispose();
      blockMat.dispose();
      vehGeo.dispose();
      vehMat.dispose();
      renderer.dispose();
    };
  }, [webglReady]);

  // Camera transition for 2D/3D, Focus Presets, and Reset
  useEffect(() => {
    if (!cameraRef.current || !controlsRef.current) return;
    if (cameraPreset) {
      const dist = cameraPreset.distance ?? 48;
      cameraTargetDesiredRef.current = {
        target: new THREE.Vector3(cameraPreset.x, 0, cameraPreset.z),
        pos:
          viewDimension === '2d'
            ? new THREE.Vector3(cameraPreset.x, dist * 1.45, cameraPreset.z + 0.01)
            : new THREE.Vector3(cameraPreset.x, dist * 0.72, cameraPreset.z + dist * 0.85)
      };
    } else {
      cameraTargetDesiredRef.current = {
        target: new THREE.Vector3(0, 0, 0),
        pos:
          viewDimension === '2d'
            ? new THREE.Vector3(0, 128, 0.01)
            : new THREE.Vector3(0, 72, 92)
      };
    }
  }, [viewDimension, cameraPreset, resetSignal]);

  // Rebuild city network geometry & vehicles whenever data or visual mode updates
  useEffect(() => {
    const group = dynamicGroupRef.current;
    if (!webglReady || !group) return;

    // Clean previous meshes safely
    while (group.children.length > 0) {
      const obj = group.children[0] as THREE.Mesh;
      if (obj.geometry) obj.geometry.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else if (obj.material) (obj.material as THREE.Material).dispose();
      group.remove(obj);
    }
    pickablesRef.current = [];
    pulseMeshesRef.current = [];

    const riskMap = new Map<string, RoadRiskSegment>();
    roadRisks.forEach((r) => riskMap.set(r.road_name, r));

    const newTracks: VehicleTrack[] = [];

    // 1. Road Corridors from REAL OSM segments
    segments.forEach((seg) => {
      if (!seg.coordinates || seg.coordinates.length < 2) return;
      const pts = seg.coordinates.map(([lat, lon]) => {
        const [x, z] = projectToScene(lat, lon);
        return new THREE.Vector3(x, 0.14, z);
      });

      const curve = new THREE.CatmullRomCurve3(pts);
      const radius = mode === 'traffic_density' ? 0.34 + seg.congestion_ratio * 0.45 : 0.36;
      const colorHex = getRoadColorHex(seg, mode, riskMap, airQualityAqi);
      const tubeGeo = new THREE.TubeGeometry(curve, Math.max(12, pts.length * 3), radius, 6, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: mode === 'public_transport' || mode === 'parking' ? 0.25 : 0.75,
        roughness: 0.3
      });

      const mesh = new THREE.Mesh(tubeGeo, tubeMat);
      mesh.userData = {
        selection: {
          type: 'road',
          title: seg.road_name,
          subtitle: `${seg.road_type || 'Artère OSM'} · ${seg.source_type}`,
          segment: seg,
          metrics: {
            'Vitesse': `${seg.current_speed_kmh} km/h`,
            'Flux libre': `${seg.free_flow_speed_kmh} km/h`,
            'Congestion': `${Math.round(seg.congestion_ratio * 100)}%`,
            'Statut': seg.road_closure ? 'FERMÉE' : seg.congestion_level
          }
        } as TwinSelectionEvent
      };
      group.add(mesh);
      pickablesRef.current.push(mesh);

      // Intersection anchor nodes at corridor endpoints
      const startPt = pts[0];
      const nodeMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.6, 0.45, 12),
        new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.55 })
      );
      nodeMesh.position.set(startPt.x, 0.25, startPt.z);
      nodeMesh.userData = {
        selection: {
          type: 'intersection',
          title: `Noeud ${seg.road_name.split(' (')[0]}`,
          subtitle: 'Carrefour principal géolocalisé',
          segment: seg,
          metrics: {
            'Débit vitesse': `${seg.current_speed_kmh} km/h`,
            'Niveau': seg.congestion_level
          }
        } as TwinSelectionEvent
      };
      group.add(nodeMesh);
      pickablesRef.current.push(nodeMesh);

      // Assign coherent animated vehicles strictly along this road polyline
      if (mode !== 'parking' && mode !== 'air_quality') {
        const vehForSeg = seg.road_closure
          ? 2
          : Math.max(3, Math.min(16, Math.round(4 + seg.congestion_ratio * 12)));
        const curvePts = curve.getPoints(36);
        const speedNorm = seg.road_closure
          ? 0
          : Math.max(0.015, (seg.current_speed_kmh / 95) * 0.14);
        const vehColor = new THREE.Color(
          seg.road_closure ? 0xf43f5e : seg.congestion_ratio >= 0.45 ? 0xfbbf24 : 0x67e8f9
        );

        for (let k = 0; k < vehForSeg; k++) {
          newTracks.push({
            pts: curvePts,
            progress: k / vehForSeg,
            speedUnitsPerSec: speedNorm,
            color: vehColor,
            stopped: seg.road_closure || seg.current_speed_kmh <= 2
          });
        }
      }
    });

    // 2. Alternative / Detour Polylines (Simulation Studio)
    detourPolylines.forEach((poly, i) => {
      if (poly.length < 2) return;
      const pts = poly.map(([lat, lon]) => {
        const [x, z] = projectToScene(lat, lon);
        return new THREE.Vector3(x, 0.42, z);
      });
      const curve = new THREE.CatmullRomCurve3(pts);
      const mesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 24, 0.38, 6, false),
        new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.9 })
      );
      mesh.userData = {
        selection: {
          type: 'road',
          title: `Délestage Recommandé #${i + 1}`,
          subtitle: 'Corridor alternatif calculé'
        } as TwinSelectionEvent
      };
      group.add(mesh);
    });

    // 3. Public Transport GTFS Lines
    if (transit?.lines && (mode === 'public_transport' || mode === 'live_traffic')) {
      transit.lines.forEach((line) => {
        const raw = line.polyline || line.polylines_all_directions?.[0];
        if (!raw || raw.length < 2) return;
        const pts = raw.map(([lat, lon]) => {
          const [x, z] = projectToScene(lat, lon);
          return new THREE.Vector3(x, mode === 'public_transport' ? 0.55 : 0.28, z);
        });
        const curve = new THREE.CatmullRomCurve3(pts);
        const col = new THREE.Color(line.route_color || '#f43f5e');
        const mesh = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 32, mode === 'public_transport' ? 0.45 : 0.16, 6, false),
          new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: mode === 'public_transport' ? 0.95 : 0.42
          })
        );
        group.add(mesh);

        if (mode === 'public_transport') {
          const tramPts = curve.getPoints(36);
          for (let v = 0; v < 4; v++) {
            newTracks.push({
              pts: tramPts,
              progress: v / 4,
              speedUnitsPerSec: 0.055,
              color: col,
              stopped: false
            });
          }
        }
      });
    }

    // 4. Incidents & Citizen Reports Pulsating Markers
    const allIncidents: {
      title: string;
      desc: string;
      lat: number;
      lon: number;
      raw: IncidentItem | CitizenReportItem;
    }[] = [];

    incidents.forEach((inc) => {
      if (inc.coordinates && inc.coordinates[0]) {
        allIncidents.push({
          title: inc.road_name || 'Incident Trafic',
          desc: inc.description,
          lat: inc.coordinates[0][0],
          lon: inc.coordinates[0][1],
          raw: inc
        });
      }
    });
    citizenReports.forEach((rep) => {
      allIncidents.push({
        title: `${rep.report_type} — ${rep.road_name || 'Casablanca'}`,
        desc: rep.description || 'Signalement citoyen actif',
        lat: rep.latitude,
        lon: rep.longitude,
        raw: rep
      });
    });

    allIncidents.forEach((item) => {
      const [x, z] = projectToScene(item.lat, item.lon);
      const beacon = new THREE.Mesh(
        new THREE.ConeGeometry(0.95, 3.2, 8),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e })
      );
      beacon.position.set(x, 1.9, z);
      beacon.rotation.x = Math.PI;
      beacon.userData = {
        selection: {
          type: 'incident',
          title: item.title,
          subtitle: item.desc,
          incident: item.raw
        } as TwinSelectionEvent
      };
      group.add(beacon);
      pickablesRef.current.push(beacon);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 1.7, 24),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.25, z);
      group.add(ring);
      pulseMeshesRef.current.push(ring);
    });

    // 5. Smart Parking 3D Pylons
    if (mode === 'parking' || parkings.length > 0) {
      const limit = mode === 'parking' ? 140 : 40;
      parkings.slice(0, limit).forEach((p) => {
        const [x, z] = projectToScene(p.lat, p.lon);
        const capKnown = typeof p.capacity === 'number' && p.capacity > 0;
        const h = mode === 'parking' ? (capKnown ? Math.min(6, 1.8 + (p.capacity || 20) / 80) : 2.1) : 1.1;
        const col = capKnown ? 0x10b981 : 0x38bdf8;
        const pylon = new THREE.Mesh(
          new THREE.BoxGeometry(0.9, h, 0.9),
          new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: mode === 'parking' ? 0.92 : 0.45
          })
        );
        pylon.position.set(x, h / 2, z);
        pylon.userData = {
          selection: {
            type: 'parking',
            title: p.name || `Parking OSM #${p.osm_id}`,
            subtitle: capKnown ? `Capacité connue OSM: ${p.capacity} places` : 'Capacité OSM non renseignée',
            parking: p,
            metrics: {
              'Disponibilité live': 'Non raccordée',
              'Source': 'OpenStreetMap PBF'
            }
          } as TwinSelectionEvent
        };
        group.add(pylon);
        pickablesRef.current.push(pylon);
      });
    }

    // 6. Air Quality Atmospheric Overlay Halo
    if (mode === 'air_quality') {
      const aqiColor = (airQualityAqi ?? 25) > 50 ? 0xf59e0b : 0x06b6d4;
      const dome = new THREE.Mesh(
        new THREE.CircleGeometry(78, 48),
        new THREE.MeshBasicMaterial({
          color: aqiColor,
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide
        })
      );
      dome.rotation.x = -Math.PI / 2;
      dome.position.y = 0.08;
      group.add(dome);
    }

    vehiclesRef.current = newTracks;
  }, [webglReady, segments, incidents, citizenReports, transit, parkings, roadRisks, airQualityAqi, mode, detourPolylines]);

  // WebGL Graceful 2.5D Fallback
  if (!webglReady) {
    return (
      <div className={`relative w-full overflow-hidden rounded-2xl border border-cyan-500/30 bg-[#050914] hud-grid-bg ${heightClass}`}>
        <div className="absolute top-3 left-3 z-10 rounded-lg bg-amber-500/20 border border-amber-400/40 px-2.5 py-1 text-[10px] font-bold text-amber-300">
          Mode Repli 2.5D SVG (WebGL désactivé sur cet appareil)
        </div>
        <svg viewBox="-120 -80 240 160" className="h-full w-full">
          {segments.map((seg) => {
            const d = seg.coordinates
              .map(([lat, lon], idx) => {
                const [x, z] = projectToScene(lat, lon);
                return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${z.toFixed(1)}`;
              })
              .join(' ');
            const stroke = seg.road_closure || seg.congestion_ratio > 0.5 ? '#ef4444' : seg.congestion_ratio > 0.25 ? '#f59e0b' : '#10b981';
            return (
              <path
                key={seg.segment_id}
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={1.6}
                className="cursor-pointer hover:opacity-80"
                onClick={() =>
                  onSelectEntity?.({
                    type: 'road',
                    title: seg.road_name,
                    segment: seg
                  })
                }
              />
            );
          })}
        </svg>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`relative w-full overflow-hidden rounded-2xl bg-[#050914] cursor-grab active:cursor-grabbing ${heightClass}`}
      aria-label="Jumeau Numérique 3D Casablanca"
    />
  );
};
