"use client";

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { feature, neighbors } from "topojson-client";
import { geoEquirectangular, geoPath } from "d3-geo";
import type { Topology } from "topojson-specification";
import countriesTopo from "world-atlas/countries-110m.json";
import type { Impact, NewsEvent } from "@/lib/types";

export interface GlobeHandle {
  flyTo: (lat: number, lng: number, distance?: number) => void;
  reset: () => void;
  zoom: (factor: number) => void;
}

interface Props {
  events: NewsEvent[];
  selectedId: string | null;
  selectedCountry: string | null;
  onSelectEvent: (id: string | null) => void;
  onSelectCountry: (name: string | null) => void;
  onUnsupported: () => void;
  now: string;
}

const IMPACT_COLOR: Record<Impact, number> = { critical: 0xd95766, high: 0xe5a23b, medium: 0x3567f6, low: 0x8aa0c8 };
const IMPACT_SIZE: Record<Impact, number> = { critical: 0.038, high: 0.031, medium: 0.025, low: 0.019 };
const REGION_CENTER: Record<string, [number, number]> = {
  "North America": [40, -100], Europe: [50, 12], India: [21, 78], "Asia Pacific": [8, 115], "Latin America": [-15, -60],
};

const MARKER_GAP = 0.12; // minimum distance between marker centres on the unit sphere

/**
 * Stories concentrated in one place would stack into an unreadable blob. The most material event keeps the true location; the
 * others are placed on a sunflower spiral around it until they clear every marker already placed (a thin line links each back
 * to the real place, so the layout never misleads). Deterministic: same events, same layout.
 */
function layoutMarkers(events: NewsEvent[], countryAt: (lat: number, lng: number) => number) {
  const out = new Map<string, { pos: THREE.Vector3; anchor: THREE.Vector3 }>();
  const placed: THREE.Vector3[] = [];
  const order = events.filter((e) => e.location).sort((a, b) => b.materiality - a.materiality || a.id.localeCompare(b.id));
  for (const e of order) {
    const anchor = latLng(e.location!.lat, e.location!.lng, 1).normalize();
    const east = new THREE.Vector3(0, 1, 0).cross(anchor);
    if (east.lengthSq() < 1e-6) east.set(1, 0, 0);
    east.normalize();
    const north = anchor.clone().cross(east).normalize();
    const home = (() => { const { lat, lng } = toLatLng(anchor); return countryAt(lat, lng); })();
    let pos: THREE.Vector3 | null = null;
    // Markers stay on land: first inside the event's own country, then on any neighbouring land. Never in the ocean.
    for (const tier of [0, 1]) {
      for (let k = 0; k < 160 && !pos; k++) {
        const r = MARKER_GAP * 0.9 * Math.sqrt(k), th = k * 2.39996;
        const cand = k === 0 ? anchor : anchor.clone().addScaledVector(east, Math.cos(th) * r).addScaledVector(north, Math.sin(th) * r).normalize();
        if (k > 0) { const { lat, lng } = toLatLng(cand); const id = countryAt(lat, lng); if (tier === 0 ? !(home > 0 && id === home) : id <= 0) continue; }
        if (placed.every((q) => q.distanceTo(cand) >= MARKER_GAP)) pos = cand;
      }
      if (pos) break;
    }
    pos ??= anchor;
    placed.push(pos);
    out.set(e.id, { pos, anchor });
  }
  return out;
}

export const latLng = (lat: number, lng: number, r = 1) => {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lng + 180) * Math.PI) / 180;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
};

function toLatLng(p: THREE.Vector3) {
  const n = p.clone().normalize();
  const lat = 90 - (Math.acos(n.y) * 180) / Math.PI;
  let lng = (Math.atan2(n.z, -n.x) * 180) / Math.PI - 180;
  if (lng < -180) lng += 360;
  return { lat, lng };
}

const topo = countriesTopo as unknown as Topology;
const countries = (feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection<GeoJSON.Geometry, { name: string }>).features;

/**
 * Four-colour the map so no two bordering countries share a colour (planar graphs always allow it). DSATUR with backtracking on the
 * real adjacency from the topology; a step cap guards against a pathological search, falling back to a greedy assignment.
 */
function fourColor(adj: number[][]): number[] {
  const n = adj.length, col: number[] = new Array(n).fill(-1);
  let steps = 0;
  const solve = (left: number): boolean => {
    if (!left) return true;
    if (++steps > 200_000) return false;
    let v = -1, best = -1;
    for (let i = 0; i < n; i++) {
      if (col[i] !== -1) continue;
      const sat = new Set(adj[i].map((u) => col[u]).filter((c) => c >= 0)).size;
      const score = sat * 1000 + adj[i].length;
      if (score > best) { best = score; v = i; }
    }
    for (let c = 0; c < 4; c++) {
      if (adj[v].every((u) => col[u] !== c)) { col[v] = c; if (solve(left - 1)) return true; col[v] = -1; }
    }
    return false;
  };
  if (!solve(n)) { col.fill(-1); for (let i = 0; i < n; i++) { const used = new Set(adj[i].map((u) => col[u])); col[i] = [0, 1, 2, 3].find((c) => !used.has(c)) ?? 0; } }
  return col;
}
const COUNTRY_COLOR = fourColor(neighbors((topo.objects.countries as unknown as { geometries: unknown[] }).geometries as never));
// Four bright tints (sky, cyan, violet, mint): no white, and no warm hue, so the red and amber impact markers stay distinct.
const PALETTE = [0x7db4ff, 0x62d6e0, 0xa38cff, 0x72e0b0].map((h) => new THREE.Color(h));

function buildIdMap(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, h);
  const proj = geoEquirectangular().fitSize([w, h], { type: "Sphere" } as never);
  const path = geoPath(proj, ctx);
  countries.forEach((f, i) => {
    const id = i + 1;
    ctx.fillStyle = `rgb(${id & 255},${(id >> 8) & 255},0)`;
    ctx.beginPath(); path(f as never); ctx.fill();
  });
  return { data: ctx.getImageData(0, 0, w, h).data, w, h };
}

const Globe = forwardRef<GlobeHandle, Props>(function Globe(props, ref) {
  const mount = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const api = useRef<GlobeHandle>({ flyTo: () => {}, reset: () => {}, zoom: () => {} });
  const propsRef = useRef(props);
  propsRef.current = props;
  const sync = useRef<{ updateMarkers: () => void; updateCountry: () => void; updateArcs: () => void } | null>(null);

  useImperativeHandle(ref, () => ({ flyTo: (a, b, c) => api.current.flyTo(a, b, c), reset: () => api.current.reset(), zoom: (f) => api.current.zoom(f) }), []);

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
      if (!renderer.getContext()) throw new Error("no webgl");
    } catch {
      propsRef.current.onUnsupported();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.cursor = "grab";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
    const HOME = { lat: 22, lng: 35, dist: 3.0 };
    const setCam = (lat: number, lng: number, dist: number) => camera.position.copy(latLng(lat, lng, dist));
    setCam(HOME.lat, HOME.lng, HOME.dist);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false; controls.enableDamping = true; controls.dampingFactor = 0.07;
    controls.minDistance = 1.55; controls.maxDistance = 5; controls.rotateSpeed = 0.55; controls.zoomSpeed = 0.7;
    controls.autoRotate = !reduced; controls.autoRotateSpeed = 0.35;

    const world = new THREE.Group();
    scene.add(world);

    // Ocean body: pale blue with fresnel rim glow
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(1, 96, 96),
      new THREE.ShaderMaterial({
        uniforms: { cA: { value: new THREE.Color(0xeaf1ff) }, cB: { value: new THREE.Color(0xa9c0ff) }, rim: { value: new THREE.Color(0x73d8e8) } },
        vertexShader: "varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix*normal); vP = (modelViewMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ",
        fragmentShader: "uniform vec3 cA; uniform vec3 cB; uniform vec3 rim; varying vec3 vN; varying vec3 vP; void main(){ float f = pow(1.0-max(dot(vN, normalize(-vP)),0.0), 2.4); float l = 0.5+0.5*dot(vN, normalize(vec3(-0.5,0.7,0.6))); vec3 c = mix(cB, cA, l); c = mix(c, rim, f*0.85); gl_FragColor = vec4(c,1.0);} ",
      }),
    );
    world.add(body);

    // Atmosphere halo
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(1.16, 64, 64),
      new THREE.ShaderMaterial({
        transparent: true, side: THREE.BackSide, depthWrite: false,
        vertexShader: "varying vec3 vN; void main(){ vN = normalize(normalMatrix*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ",
        fragmentShader: "varying vec3 vN; void main(){ float i = pow(0.62 - dot(vN, vec3(0.0,0.0,1.0)), 2.6); gl_FragColor = vec4(0.42,0.68,1.0, clamp(i,0.0,1.0)*0.55);} ",
      }),
    );
    scene.add(halo);

    // Hexagonal dot-matrix land from a country-id map
    const idMap = buildIdMap(2048, 1024);
    const countryAt = (lat: number, lng: number) => {
      const x = Math.min(idMap.w - 1, Math.max(0, Math.floor(((lng + 180) / 360) * idMap.w)));
      const y = Math.min(idMap.h - 1, Math.max(0, Math.floor(((90 - lat) / 180) * idMap.h)));
      const i = (y * idMap.w + x) * 4;
      return idMap.data[i] + (idMap.data[i + 1] << 8);
    };
    const pts: { p: THREE.Vector3; id: number }[] = [];
    const dLat = 1.55;
    for (let lat = -58, row = 0; lat <= 84; lat += dLat, row++) {
      const dLng = dLat / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
      for (let lng = -180 + (row % 2 ? dLng / 2 : 0); lng < 180; lng += dLng) {
        const id = countryAt(lat, lng);
        if (id > 0) pts.push({ p: latLng(lat, lng, 1.003), id });
      }
    }
    const hexGeo = new THREE.CircleGeometry(0.0105, 6);
    const hexMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.FrontSide });
    const hexes = new THREE.InstancedMesh(hexGeo, hexMat, pts.length);
    const dummy = new THREE.Object3D();
    const baseCol = new Float32Array(pts.length * 3);
    const tmp = new THREE.Color();
    pts.forEach((pt, i) => {
      dummy.position.copy(pt.p); dummy.lookAt(pt.p.clone().multiplyScalar(2)); dummy.updateMatrix();
      hexes.setMatrixAt(i, dummy.matrix);
      const shade = 0.88 + 0.12 * Math.sin(pt.p.x * 7 + pt.p.y * 5) * Math.cos(pt.p.z * 6);
      tmp.copy(PALETTE[COUNTRY_COLOR[pt.id - 1] ?? 0]).multiplyScalar(shade);
      baseCol.set([tmp.r, tmp.g, tmp.b], i * 3);
      hexes.setColorAt(i, tmp);
    });
    world.add(hexes);

    const paintCountry = () => {
      const sel = propsRef.current.selectedCountry;
      const selId = sel ? countries.findIndex((c) => c.properties.name === sel) + 1 : 0;
      const hi = new THREE.Color(0x3567f6);
      pts.forEach((pt, i) => {
        if (selId && pt.id === selId) tmp.copy(hi);
        else tmp.setRGB(baseCol[i * 3], baseCol[i * 3 + 1], baseCol[i * 3 + 2]);
        hexes.setColorAt(i, tmp);
      });
      if (hexes.instanceColor) hexes.instanceColor.needsUpdate = true;
    };
    paintCountry();

    // Markers: impact = colour + core size; coverage = outer ring radius; recency = brightness. Pulse only for critical.
    const markerGroup = new THREE.Group();
    world.add(markerGroup);
    const hitTargets: THREE.Object3D[] = [];
    const pulses: THREE.Mesh[] = [];
    const markerById = new Map<string, THREE.Group>();
    const disposables: { dispose: () => void }[] = [hexGeo, hexMat];

    let layout = new Map<string, { pos: THREE.Vector3; anchor: THREE.Vector3 }>();

    const updateMarkers = () => {
      markerGroup.children.slice().forEach((c) => markerGroup.remove(c));
      hitTargets.length = 0; pulses.length = 0; markerById.clear();
      const { events, selectedId, now } = propsRef.current;
      layout = layoutMarkers(events, countryAt);
      for (const e of events) {
        if (!e.location) continue;
        const g = new THREE.Group();
        const lay = layout.get(e.id)!;
        const n = lay.pos;
        if (lay.pos.distanceTo(lay.anchor) > 1e-4) {
          // Displaced marker: a small dot at the true place and a faint line to the marker, so the layout never misleads.
          const pts = Array.from({ length: 9 }, (_, i) => lay.anchor.clone().lerp(lay.pos, i / 8).normalize().multiplyScalar(1.0042));
          const lineM = new THREE.LineBasicMaterial({ color: 0x3567f6, transparent: true, opacity: 0.6, depthWrite: false });
          const lineG = new THREE.BufferGeometry().setFromPoints(pts);
          markerGroup.add(new THREE.Line(lineG, lineM));
          const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 10, 10), new THREE.MeshBasicMaterial({ color: 0x3567f6, transparent: true, opacity: 0.7 }));
          dot.position.copy(lay.anchor.clone().multiplyScalar(1.0045));
          markerGroup.add(dot);
          disposables.push(lineM, lineG, dot.geometry, dot.material as THREE.Material);
        }
        g.position.copy(n.clone().multiplyScalar(1.004));
        g.lookAt(n.clone().multiplyScalar(2));
        const filtered = e.feed === "filtered";
        const col = filtered ? 0xc3cddd : IMPACT_COLOR[e.impact];
        const rec = Math.max(0, 1 - (+new Date(now) - +new Date(e.lastUpdated)) / (72 * 3600_000));
        const sel = selectedId === e.id;

        const ringR = Math.min(0.085, 0.045 + 0.011 * Math.sqrt(e.articleCount));
        const ring = new THREE.Mesh(new THREE.RingGeometry(ringR, ringR + 0.0045, 48), new THREE.MeshBasicMaterial({ color: 0x3567f6, transparent: true, opacity: filtered ? 0.25 : 0.5, side: THREE.DoubleSide, depthWrite: false }));
        g.add(ring);
        const stemH = 0.045;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, stemH, 6), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8 }));
        stem.rotation.x = Math.PI / 2; stem.position.z = stemH / 2;
        g.add(stem);
        const core = new THREE.Mesh(new THREE.SphereGeometry(IMPACT_SIZE[e.impact] * (sel ? 1.35 : 1), 20, 20), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: filtered ? 0.7 : 0.5 + 0.5 * rec }));
        core.position.z = stemH;
        g.add(core);
        const halo2 = new THREE.Mesh(new THREE.SphereGeometry(IMPACT_SIZE[e.impact] * 1.9, 16, 16), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: sel ? 0.28 : 0.13, depthWrite: false }));
        halo2.position.z = stemH;
        g.add(halo2);
        if (e.impact === "critical" && !filtered) {
          const pulse = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.038, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
          pulse.position.z = stemH * 0.5;
          g.add(pulse); pulses.push(pulse);
        }
        const hit = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), new THREE.MeshBasicMaterial({ visible: false }));
        hit.position.z = stemH; hit.userData.eventId = e.id;
        g.add(hit); hitTargets.push(hit);
        markerGroup.add(g); markerById.set(e.id, g);
        g.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) disposables.push(m.geometry); if (m.material) disposables.push(m.material as THREE.Material); });
      }
    };
    updateMarkers();

    // Arcs to affected markets for the selected event
    const arcGroup = new THREE.Group();
    world.add(arcGroup);
    const travellers: { mesh: THREE.Mesh; curve: THREE.QuadraticBezierCurve3; t: number; speed: number }[] = [];
    const updateArcs = () => {
      arcGroup.children.slice().forEach((c) => { arcGroup.remove(c); (c as THREE.Mesh).geometry?.dispose(); });
      travellers.length = 0;
      const { events, selectedId } = propsRef.current;
      const e = events.find((x) => x.id === selectedId);
      if (!e) return;
      if (!e.location) return;
      const from = (layout.get(e.id)?.pos ?? latLng(e.location.lat, e.location.lng, 1).normalize()).clone().multiplyScalar(1.01);
      for (const m of e.affectedMarkets) {
        const c = REGION_CENTER[m];
        if (!c) continue;
        const to = latLng(c[0], c[1], 1.01);
        if (to.distanceTo(from) < 0.15) continue;
        const mid = from.clone().add(to).multiplyScalar(0.5).normalize().multiplyScalar(1 + Math.min(0.55, from.distanceTo(to) * 0.42));
        const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.0028, 6, false), new THREE.MeshBasicMaterial({ color: 0x3567f6, transparent: true, opacity: 0.55, depthWrite: false }));
        arcGroup.add(tube);
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.01, 12, 12), new THREE.MeshBasicMaterial({ color: 0x73d8e8 }));
        arcGroup.add(dot);
        const end = new THREE.Mesh(new THREE.RingGeometry(0.018, 0.024, 32), new THREE.MeshBasicMaterial({ color: 0x3567f6, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
        end.position.copy(to); end.lookAt(to.clone().multiplyScalar(2));
        arcGroup.add(end);
        travellers.push({ mesh: dot, curve, t: Math.random(), speed: 0.25 + Math.random() * 0.1 });
      }
    };
    updateArcs();
    sync.current = { updateMarkers, updateCountry: paintCountry, updateArcs };

    // Fly-to animation
    let fly: { from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; fromD: number; toD: number } | null = null;
    const flyTo = (lat: number, lng: number, dist?: number) => {
      const targetD = dist ?? Math.min(controls.maxDistance, Math.max(controls.minDistance, camera.position.length() > 2.6 ? 2.5 : camera.position.length()));
      fly = { from: camera.position.clone().normalize(), to: latLng(lat, lng, 1).normalize(), t: 0, dur: reduced ? 0.01 : 1.1, fromD: camera.position.length(), toD: targetD };
      controls.autoRotate = false;
    };
    api.current = {
      flyTo,
      reset: () => { flyTo(HOME.lat, HOME.lng, HOME.dist); },
      zoom: (f) => { fly = null; const d = THREE.MathUtils.clamp(camera.position.length() * f, controls.minDistance, controls.maxDistance); camera.position.setLength(d); },
    };

    // Interaction
    const ray = new THREE.Raycaster();
    const ptr = new THREE.Vector2();
    const setPtr = (ev: PointerEvent | MouseEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
    };
    const pickMarker = () => ray.intersectObjects(hitTargets, false)[0]?.object.userData.eventId as string | undefined;
    let down = { x: 0, y: 0 };
    const onDown = (ev: PointerEvent) => { down = { x: ev.clientX, y: ev.clientY }; renderer.domElement.style.cursor = "grabbing"; controls.autoRotate = false; };
    const onUp = (ev: PointerEvent) => {
      renderer.domElement.style.cursor = "grab";
      if (Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 5) return;
      setPtr(ev);
      const id = pickMarker();
      if (id) { propsRef.current.onSelectEvent(id); return; }
      const hit = ray.intersectObject(body, false)[0];
      if (hit) {
        const { lat, lng } = toLatLng(world.worldToLocal(hit.point.clone()));
        const cid = countryAt(lat, lng);
        propsRef.current.onSelectCountry(cid > 0 ? countries[cid - 1].properties.name : null);
        if (cid > 0) flyTo(lat, lng, Math.min(camera.position.length(), 2.4));
      } else {
        propsRef.current.onSelectEvent(null);
      }
    };
    const onMove = (ev: PointerEvent) => {
      if (ev.buttons) { setHover(null); return; }
      setPtr(ev);
      const id = pickMarker();
      renderer.domElement.style.cursor = id ? "pointer" : "grab";
      if (id) { const r = renderer.domElement.getBoundingClientRect(); setHover({ id, x: ev.clientX - r.left, y: ev.clientY - r.top }); } else setHover(null);
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerleave", () => setHover(null));

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    let raf = 0;
    const clock = new THREE.Clock();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = clock.getDelta(); const t = clock.elapsedTime;
      if (fly) {
        fly.t += dt / fly.dur;
        const k = Math.min(1, fly.t); const e = 1 - Math.pow(1 - k, 3);
        const dir = fly.from.clone().lerp(fly.to, e).normalize();
        camera.position.copy(dir.multiplyScalar(THREE.MathUtils.lerp(fly.fromD, fly.toD, e)));
        if (k >= 1) fly = null;
      }
      if (!reduced) {
        pulses.forEach((p, i) => { const s = 1 + ((t * 0.6 + i * 0.3) % 1) * 1.9; p.scale.setScalar(s); (p.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - ((t * 0.6 + i * 0.3) % 1)); });
        travellers.forEach((tr) => { tr.t = (tr.t + dt * tr.speed) % 1; tr.mesh.position.copy(tr.curve.getPoint(tr.t)); });
      } else travellers.forEach((tr) => tr.mesh.position.copy(tr.curve.getPoint(0.5)));
      // Keep marker sizes legible when zoomed in
      const zf = THREE.MathUtils.clamp(camera.position.length() / 3.3, 0.55, 1.2);
      markerGroup.children.forEach((g) => g.scale.setScalar(zf));
      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointermove", onMove);
      disposables.forEach((d) => { try { d.dispose(); } catch { /* noop */ } });
      hexes.dispose(); renderer.dispose();
      renderer.domElement.remove();
      sync.current = null;
    };
  }, []);

  // React to prop changes without rebuilding the scene
  useEffect(() => { sync.current?.updateMarkers(); sync.current?.updateArcs(); }, [props.events, props.selectedId, props.now]);
  useEffect(() => { sync.current?.updateCountry(); }, [props.selectedCountry]);

  const hovered = hover ? props.events.find((e) => e.id === hover.id) : null;
  return (
    <div className="relative h-full w-full">
      <div ref={mount} className="h-full w-full" role="img" aria-label="Interactive 3D globe of news events. Drag to rotate, scroll to zoom, click a marker to open its event." />
      {hovered && hover && (
        <div className="ns-glass pointer-events-none absolute z-10 max-w-[260px] rounded-xl px-3 py-2 text-xs" style={{ left: Math.min(hover.x + 14, 9999), top: hover.y + 14 }}>
          <div className="font-semibold leading-snug text-ink">{hovered.headline}</div>
          <div className="mt-1 text-muted">{hovered.location?.place ?? "Location not determined"} · {hovered.impact} impact · {hovered.articleCount} articles</div>
        </div>
      )}
    </div>
  );
});

export default Globe;
