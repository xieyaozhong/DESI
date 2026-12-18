(() => {
  "use strict";

  /*
   * Crystal solids
   * --------------
   * One fixed batch of 24 glass shards. Every theme re-forges the same shards
   * into a different three-dimensional solid: each shard flies off its current
   * face, tumbles, and locks onto a face of the next solid (matched by an
   * optimal assignment so travel stays short). The theme's mathematics floats
   * inside the crystal as a hologram once the shards lock.
   */

  const TAU = Math.PI * 2;
  const SHARD_COUNT = 24;
  const COLORS = {
    wave: [120, 255, 230],
    orbit: [112, 202, 255],
    spiral: [243, 216, 145],
    fractal: [166, 140, 255],
    modular: [255, 143, 190],
    fourier: [255, 191, 110],
    lorenz: [95, 245, 175],
    cellular: [120, 170, 255],
    ulam: [242, 248, 181],
    rose: [224, 126, 255],
  };

  // ---------------------------------------------------------------- vectors
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const length = (a) => Math.hypot(a[0], a[1], a[2]);
  const normalize = (a) => {
    const l = length(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  const mix = (a, b, t) => a + (b - a) * t;
  const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const centroid = (tri) => mul(add(add(tri[0], tri[1]), tri[2]), 1 / 3);
  const faceNormal = (tri) => normalize(cross(sub(tri[1], tri[0]), sub(tri[2], tri[0])));

  // ------------------------------------------------------------- quaternions
  // [w, x, y, z]
  const quatAxisAngle = (axis, angle) => {
    const [x, y, z] = normalize(axis);
    const s = Math.sin(angle / 2);
    return [Math.cos(angle / 2), x * s, y * s, z * s];
  };
  const quatMul = (a, b) => [
    a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
  ];
  const quatRotate = (q, v) => {
    const u = [q[1], q[2], q[3]];
    const t = mul(cross(u, v), 2);
    return add(add(v, mul(t, q[0])), cross(u, t));
  };
  const quatNormalize = (q) => {
    const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  };
  const quatSlerp = (a, b, t) => {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    let end = b;
    if (d < 0) {
      d = -d;
      end = [-b[0], -b[1], -b[2], -b[3]];
    }
    if (d > 0.9995) {
      return quatNormalize(a.map((value, index) => mix(value, end[index], t)));
    }
    const theta = Math.acos(d);
    const sin = Math.sin(theta);
    const wa = Math.sin((1 - t) * theta) / sin;
    const wb = Math.sin(t * theta) / sin;
    return a.map((value, index) => value * wa + end[index] * wb);
  };
  const quatFromBasis = (e1, e2, n) => {
    const m00 = e1[0], m01 = e2[0], m02 = n[0];
    const m10 = e1[1], m11 = e2[1], m12 = n[1];
    const m20 = e1[2], m21 = e2[2], m22 = n[2];
    const trace = m00 + m11 + m22;
    let q;
    if (trace > 0) {
      const s = Math.sqrt(trace + 1) * 2;
      q = [0.25 * s, (m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s];
    } else if (m00 > m11 && m00 > m22) {
      const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
      q = [(m21 - m12) / s, 0.25 * s, (m01 + m10) / s, (m02 + m20) / s];
    } else if (m11 > m22) {
      const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
      q = [(m02 - m20) / s, (m01 + m10) / s, 0.25 * s, (m12 + m21) / s];
    } else {
      const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
      q = [(m10 - m01) / s, (m02 + m20) / s, (m12 + m21) / s, 0.25 * s];
    }
    return quatNormalize(q);
  };
  const QUAT_IDENTITY = [1, 0, 0, 0];

  // A shard pose: centroid, orientation, and its 2D outline in its own plane.
  function poseFromTriangle(tri) {
    const c = centroid(tri);
    const e1 = normalize(sub(tri[1], tri[0]));
    const n = faceNormal(tri);
    const e2 = cross(n, e1);
    return {
      c,
      q: quatFromBasis(e1, e2, n),
      p: tri.map((vertex) => {
        const d = sub(vertex, c);
        return [dot(d, e1), dot(d, e2)];
      }),
    };
  }
  function triangleFromPose(pose, shrink = 1) {
    return pose.p.map(([x, y]) => add(pose.c, quatRotate(pose.q, [x * shrink, y * shrink, 0])));
  }

  // ------------------------------------------------------------ solid shapes
  function ring(count, radius, y, phase = 0, radiusAt = null) {
    return Array.from({ length: count }, (_, index) => {
      const angle = phase + index / count * TAU;
      const r = radiusAt ? radiusAt(index) : radius;
      return [Math.cos(angle) * r, y, Math.sin(angle) * r];
    });
  }
  function fan(points, apex) {
    return points.map((point, index) => [point, points[(index + 1) % points.length], apex]);
  }
  function band(top, bottom) {
    return top.flatMap((point, index) => {
      const next = (index + 1) % top.length;
      return [
        [point, top[next], bottom[next]],
        [point, bottom[next], bottom[index]],
      ];
    });
  }
  function facePyramid(polygon, lift) {
    const center = mul(polygon.reduce((sum, point) => add(sum, point), [0, 0, 0]), 1 / polygon.length);
    return fan(polygon, mul(center, lift));
  }
  function splitAcross(tri) {
    // Split from the vertex opposite the longest edge: a natural fracture.
    const edges = [0, 1, 2].map((index) => length(sub(tri[(index + 1) % 3], tri[index])));
    const longest = edges.indexOf(Math.max(...edges));
    const a = tri[longest];
    const b = tri[(longest + 1) % 3];
    const c = tri[(longest + 2) % 3];
    const middle = mul(add(a, b), 0.5);
    return [[a, middle, c], [middle, b, c]];
  }
  function orientOutward(tris, center = [0, 0, 0]) {
    return tris.map((tri) => {
      const normal = cross(sub(tri[1], tri[0]), sub(tri[2], tri[0]));
      return dot(normal, sub(centroid(tri), center)) < 0 ? [tri[0], tri[2], tri[1]] : tri;
    });
  }
  function transformTris(tris, q, offset = [0, 0, 0]) {
    return tris.map((tri) => tri.map((vertex) => add(quatRotate(q, vertex), offset)));
  }

  const PHI = (1 + Math.sqrt(5)) / 2;

  function icosahedron() {
    const vertices = [];
    for (const a of [-1, 1]) {
      for (const b of [-PHI, PHI]) {
        vertices.push([0, a, b], [a, b, 0], [b, 0, a]);
      }
    }
    const tris = [];
    for (let i = 0; i < 12; i += 1) {
      for (let j = i + 1; j < 12; j += 1) {
        for (let k = j + 1; k < 12; k += 1) {
          const edge = (p, q) => Math.abs(length(sub(vertices[p], vertices[q])) - 2) < 1e-6;
          if (edge(i, j) && edge(j, k) && edge(i, k)) tris.push([vertices[i], vertices[j], vertices[k]]);
        }
      }
    }
    // 20 faces; crack four of them (spread across the solid) to make 24 shards.
    const crackDirections = [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]].map(normalize);
    const cracked = new Set(crackDirections.map((direction) => {
      let best = 0;
      tris.forEach((tri, index) => {
        if (dot(normalize(centroid(tri)), direction) > dot(normalize(centroid(tris[best])), direction)) best = index;
      });
      return best;
    }));
    return orientOutward(tris.flatMap((tri, index) => (cracked.has(index) ? splitAcross(tri) : [tri])));
  }

  function bipyramid(count, radius, height, phase = 0, radiusAt = null) {
    const equator = ring(count, radius, 0, phase, radiusAt);
    return orientOutward([...fan(equator, [0, height, 0]), ...fan(equator, [0, -height, 0])]);
  }

  function twistedAntiprism() {
    const top = ring(6, 0.62, 0.74, 0);
    const bottom = ring(6, 0.62, -0.74, 0.95);
    return orientOutward([
      ...band(top, bottom),
      ...fan(top, [0, 0.98, 0]),
      ...fan(bottom, [0, -0.98, 0]),
    ]);
  }

  const OCTAHEDRON_FACES = (() => {
    const faces = [];
    for (const x of [-1, 1]) {
      for (const y of [-1, 1]) {
        for (const z of [-1, 1]) faces.push([[x, 0, 0], [0, y, 0], [0, 0, z]]);
      }
    }
    return faces;
  })();

  function stellaOctangula() {
    return orientOutward(OCTAHEDRON_FACES.flatMap((face) => {
      const apex = [face[0][0], face[1][1], face[2][2]];
      return [[face[0], face[1], apex], [face[1], face[2], apex], [face[2], face[0], apex]];
    }));
  }

  function octahedron() {
    return orientOutward(OCTAHEDRON_FACES.flatMap((face) => facePyramid(face, 1.06)));
  }

  function quartz() {
    const top = ring(6, 0.56, 0.48, 0);
    const bottom = ring(6, 0.56, -0.48, 0);
    return orientOutward([
      ...band(top, bottom),
      ...fan(top, [0, 0.98, 0]),
      ...fan(bottom, [0, -0.98, 0]),
    ]);
  }

  function twinBipyramids() {
    const wing = bipyramid(6, 0.5, 0.8, Math.PI / 6);
    const right = transformTris(wing, quatAxisAngle([0, 0, 1], -0.55), [0.52, 0.06, 0]);
    const left = transformTris(wing, quatAxisAngle([0, 0, 1], 0.55), [-0.52, 0.06, 0]);
    return [...orientOutward(right, [0.52, 0.06, 0]), ...orientOutward(left, [-0.52, 0.06, 0])];
  }

  const CUBE_FACES = (() => {
    const faces = [];
    for (let axis = 0; axis < 3; axis += 1) {
      for (const sign of [-1, 1]) {
        const u = (axis + 1) % 3;
        const v = (axis + 2) % 3;
        const corner = (a, b) => {
          const point = [0, 0, 0];
          point[axis] = sign;
          point[u] = a;
          point[v] = b;
          return point;
        };
        faces.push([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]);
      }
    }
    return faces;
  })();

  function cube() {
    return orientOutward(CUBE_FACES.flatMap((face) => facePyramid(face, 1.035)));
  }

  function tetrakisHexahedron() {
    return orientOutward(CUBE_FACES.flatMap((face) => facePyramid(face, 1.5)));
  }

  function starBipyramid() {
    return bipyramid(12, 1, 0.36, 0, (index) => (index % 2 ? 0.5 : 1));
  }

  // Each theme: geometry, how it is presented, and the order shards arrive in.
  const SOLIDS = {
    wave: { build: icosahedron, zh: "正二十面體", en: "ICOSAHEDRON", size: 1, tilt: [0.2, 0, 0.12], order: "ripple" },
    orbit: { build: () => bipyramid(12, 1, 0.5, 0), zh: "十二角雙錐", en: "DODECAGONAL BIPYRAMID", size: 1.04, tilt: [0.36, 0, 0.22], order: "sweep" },
    spiral: { build: twistedAntiprism, zh: "扭轉反稜柱", en: "TWISTED ANTIPRISM", size: 1.02, tilt: [0.08, 0, -0.16], order: "rise" },
    fractal: { build: stellaOctangula, zh: "星形八面體", en: "STELLA OCTANGULA", size: 1.08, tilt: [0.3, 0.5, 0.1], order: "core" },
    modular: { build: octahedron, zh: "正八面體", en: "OCTAHEDRON", size: 1, tilt: [0.12, 0.4, 0], order: "lattice" },
    fourier: { build: quartz, zh: "石英柱", en: "QUARTZ PRISM", size: 1.04, tilt: [0.06, 0, 0.12], order: "fall" },
    lorenz: { build: twinBipyramids, zh: "雙生雙錐", en: "TWIN BIPYRAMIDS", size: 1.08, tilt: [-0.12, 0, 0], order: "wings", sway: 0.62 },
    cellular: { build: cube, zh: "立方體", en: "CUBE", size: 0.96, tilt: [0.22, 0.62, 0], order: "fall" },
    ulam: { build: tetrakisHexahedron, zh: "四角化六面體", en: "TETRAKIS HEXAHEDRON", size: 1.02, tilt: [0.25, 0.4, 0.1], order: "scatter" },
    rose: { build: starBipyramid, zh: "星形雙錐", en: "STAR BIPYRAMID", size: 1.08, tilt: [1.05, 0, 0], order: "sweep" },
  };

  function buildSolids() {
    const solids = {};
    for (const [id, spec] of Object.entries(SOLIDS)) {
      const raw = spec.build();
      const radius = Math.max(...raw.flat().map(length));
      const scale = spec.size / radius;
      const tris = raw.map((tri) => tri.map((vertex) => mul(vertex, scale)));
      const [tx, ty, tz] = spec.tilt;
      const tilt = quatMul(quatAxisAngle([0, 0, 1], tz), quatMul(quatAxisAngle([1, 0, 0], tx), quatAxisAngle([0, 1, 0], ty)));
      solids[id] = { id, ...spec, tris, tilt };
    }
    return solids;
  }

  // Min-cost assignment (Hungarian / Kuhn–Munkres), n ≤ 24.
  function assign(cost) {
    const n = cost.length;
    const u = new Float64Array(n + 1);
    const v = new Float64Array(n + 1);
    const p = new Int32Array(n + 1);
    const way = new Int32Array(n + 1);
    for (let i = 1; i <= n; i += 1) {
      p[0] = i;
      let j0 = 0;
      const minv = new Float64Array(n + 1).fill(Infinity);
      const used = new Uint8Array(n + 1);
      do {
        used[j0] = 1;
        const i0 = p[j0];
        let delta = Infinity;
        let j1 = 0;
        for (let j = 1; j <= n; j += 1) {
          if (used[j]) continue;
          const current = cost[i0 - 1][j - 1] - u[i0] - v[j];
          if (current < minv[j]) {
            minv[j] = current;
            way[j] = j0;
          }
          if (minv[j] < delta) {
            delta = minv[j];
            j1 = j;
          }
        }
        for (let j = 0; j <= n; j += 1) {
          if (used[j]) {
            u[p[j]] += delta;
            v[j] -= delta;
          } else {
            minv[j] -= delta;
          }
        }
        j0 = j1;
      } while (p[j0] !== 0);
      do {
        const j1 = way[j0];
        p[j0] = p[j1];
        j0 = j1;
      } while (j0);
    }
    const result = new Array(n);
    for (let j = 1; j <= n; j += 1) result[p[j] - 1] = j - 1;
    return result;
  }

  const seeded = (seed) => {
    const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return value - Math.floor(value);
  };
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOutBack = (t) => {
    const c1 = 1.28;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  const bezier = (p0, p1, p2, p3, t) => {
    const s = 1 - t;
    return add(
      add(mul(p0, s * s * s), mul(p1, 3 * s * s * t)),
      add(mul(p2, 3 * s * t * t), mul(p3, t * t * t)),
    );
  };

  function arrivalRank(order, center, index) {
    const angle = Math.atan2(center[2], center[0]);
    switch (order) {
      case "ripple": return length(sub(center, [-0.7, 0.4, 0.6]));
      case "sweep": return (angle + Math.PI) / TAU;
      case "rise": return -center[1] + ((angle + Math.PI) / TAU) * 0.35;
      case "fall": return -center[1];
      case "core": return length(center);
      case "lattice": return Math.round((center[1] + 1) * 2) * 3 + ((angle + Math.PI) / TAU);
      case "wings": return Math.abs(center[0]) * 2 + (center[0] < 0 ? 0.15 : 0);
      case "scatter":
      default: return seeded(index * 7.31 + 3);
    }
  }

  // Exposed for the geometry smoke test.
  if (typeof window !== "undefined") {
    window.DesiCrystalSolids = { buildSolids, SHARD_COUNT, assign };
  }

  // ================================================================ runtime
  const reducedMotion = typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : { matches: false };
  const SPIN_SPEED = 0.00021;
  const TRANSITION_MS = 1150;
  const STAGGER_MS = 430;

  function init() {
    const sticky = document.querySelector("#crystal-passage .crystal-sticky");
    const shell = document.querySelector("#crystal-card-shell");
    const prism = shell?.querySelector(".crystal-prism");
    const passage = document.querySelector("#crystal-passage");
    const topicCanvas = document.querySelector("#crystal-topic-canvas");
    if (!sticky || !shell || !prism || !passage) return;
    if (sticky.querySelector(".crystal-solid-canvas")) return;

    const solids = buildSolids();
    const canvas = document.createElement("canvas");
    canvas.className = "crystal-solid-canvas";
    canvas.setAttribute("aria-hidden", "true");
    sticky.insertBefore(canvas, shell);
    const context = canvas.getContext("2d");
    if (!context) return;
    const holo = document.createElement("canvas");
    holo.width = holo.height = 360;
    const holoContext = holo.getContext("2d");

    shell.dataset.assemblyPieces = String(SHARD_COUNT);
    shell.dataset.assemblyGeometry = "solid";
    shell.classList.add("crystal-awaiting");
    shell.classList.remove("crystal-assembled");
    document.body.classList.add("desi-crystal-solids");

    const caption = document.querySelector("#crystal-caption");
    let solidLabel = caption?.querySelector(".crystal-caption__solid");
    if (caption && !solidLabel) {
      solidLabel = document.createElement("span");
      solidLabel.className = "crystal-caption__solid";
      caption.appendChild(solidLabel);
    }

    const state = {
      width: 0,
      height: 0,
      dpr: 1,
      cx: 0,
      cy: 0,
      radius: 200,
      visible: false,
      entered: false,
      shape: prism.dataset.crystalShape || "wave",
      solid: null,
      spin: 0.6,
      yaw: 0,
      pitch: 0.3,
      pointerYaw: 0,
      pointerPitch: 0,
      targetPointerYaw: 0,
      targetPointerPitch: 0,
      dragYawVelocity: 0,
      dragging: null,
      shards: [],
      transition: null,
      lockPulse: 0,
      holoAlpha: 0,
      raf: 0,
      lastFrame: 0,
      lastDraw: 0,
      color: COLORS.wave,
    };
    state.solid = solids[state.shape] || solids.wave;
    state.color = COLORS[state.shape] || COLORS.wave;

    const paused = () => document.body.classList.contains("motion-paused");
    const still = () => paused() || reducedMotion.matches;

    // Where the target solid's faces are right now (they spin while shards fly).
    function solidFrame(solid) {
      // Solids that read best face-on (the butterfly) sway instead of spinning.
      const angle = solid.sway ? Math.sin(state.spin * 1.6) * solid.sway : state.spin;
      return quatMul(solid.tilt, quatAxisAngle([0, 1, 0], angle));
    }
    function targetPose(shard, frame) {
      return {
        c: quatRotate(frame, shard.base.c),
        q: quatMul(frame, shard.base.q),
        p: shard.base.p,
      };
    }

    function currentPose(shard, now, frame) {
      const end = targetPose(shard, frame);
      const flight = shard.flight;
      if (!flight) return end;
      const t = clamp((now - flight.start) / flight.duration);
      if (t >= 1) {
        shard.flight = null;
        return end;
      }
      const eased = easeInOutCubic(t);
      const travel = flight.overshoot ? easeOutBack(t) : eased;
      const endNormal = quatRotate(end.q, [0, 0, 1]);
      const c = bezier(
        flight.from.c,
        add(flight.from.c, mul(flight.fromNormal, flight.burst)),
        add(end.c, mul(endNormal, flight.approach)),
        end.c,
        clamp(travel, 0, 1.08),
      );
      const q = quatMul(quatSlerp(flight.from.q, end.q, eased), quatAxisAngle(flight.axis, flight.spin * eased));
      const p = flight.from.p.map((point, index) => [
        mix(point[0], end.p[index][0], eased),
        mix(point[1], end.p[index][1], eased),
      ]);
      return { c, q, p, alpha: flight.fadeIn ? clamp(t / 0.28) : 1 };
    }

    function assignFaces(solid, fromPoses, derange = false) {
      const frame = solidFrame(solid);
      const targets = solid.tris.map((tri) => tri.map((vertex) => quatRotate(frame, vertex)));
      const targetCenters = targets.map(centroid);
      const cost = fromPoses.map((pose) => targetCenters.map((center) => {
        const d = sub(pose.c, center);
        return dot(d, d);
      }));
      let mapping = assign(cost);
      if (derange) {
        // Re-forging the same solid: every shard takes a different face
        // (7 is coprime with 24 and i ≡ 7i + 5 has no solution, so no shard stays).
        mapping = mapping.map((_, index) => mapping[(index * 7 + 5) % mapping.length]);
      }
      return mapping.map((faceIndex, shardIndex) => {
        // Keep winding; choose the vertex rotation closest to the shard.
        const from = triangleFromPose(fromPoses[shardIndex]);
        const target = targets[faceIndex];
        let bestShift = 0;
        let bestCost = Infinity;
        for (let shift = 0; shift < 3; shift += 1) {
          let total = 0;
          for (let k = 0; k < 3; k += 1) {
            const d = sub(from[k], target[(k + shift) % 3]);
            total += dot(d, d);
          }
          if (total < bestCost) {
            bestCost = total;
            bestShift = shift;
          }
        }
        const baseTri = solid.tris[faceIndex];
        const ordered = [0, 1, 2].map((k) => baseTri[(k + bestShift) % 3]);
        return { faceIndex, base: poseFromTriangle(ordered) };
      });
    }

    function scatteredPose(base, frame, index) {
      const target = { c: quatRotate(frame, base.c), q: quatMul(frame, base.q), p: base.p };
      const direction = normalize(add(normalize(target.c), [
        seeded(index * 3.1) - 0.5,
        seeded(index * 5.7) - 0.5,
        seeded(index * 9.3) - 0.5,
      ].map((value) => value * 1.1)));
      const distance = 2.4 + seeded(index * 1.7) * 1.4;
      const randomAxis = normalize([seeded(index * 2.3) - 0.5, seeded(index * 4.1) - 0.5, seeded(index * 6.7) - 0.5]);
      return {
        c: mul(direction, distance),
        q: quatMul(quatAxisAngle(randomAxis, seeded(index * 8.9) * TAU), target.q),
        p: base.p.map(([x, y]) => [x * 0.7, y * 0.7]),
      };
    }

    function forge(shape, { mode = "switch", now = performance.now() } = {}) {
      const solid = solids[shape] || solids.wave;
      const previousFrame = state.solid ? solidFrame(state.solid) : QUAT_IDENTITY;
      state.shape = shape;
      state.solid = solid;
      state.color = COLORS[shape] || COLORS.wave;
      if (solidLabel) solidLabel.textContent = `${solid.zh} · ${SHARD_COUNT} 枚碎片`;
      const phase = document.querySelector("#crystal-phase");
      if (phase) phase.textContent = `SOLID / ${solid.en}`;
      shell.dataset.solid = solid.en.toLowerCase().replace(/\s+/g, "-");

      const frame = solidFrame(solid);
      let fromPoses;
      if (!state.shards.length || mode === "initial") {
        const firstAssignment = solid.tris.map((tri) => ({ base: poseFromTriangle(tri) }));
        fromPoses = firstAssignment.map((item, index) => scatteredPose(item.base, frame, index));
        state.shards = firstAssignment.map((item, index) => ({ index, base: item.base, flight: null }));
      } else {
        fromPoses = state.shards.map((shard) => currentPose(shard, now, previousFrame));
      }
      const assignment = assignFaces(solid, fromPoses, mode === "reshuffle");
      const instant = still() || !state.visible;
      const ranks = assignment.map((item, index) => ({
        index,
        rank: arrivalRank(solid.order, centroid(solid.tris[item.faceIndex]), index),
      })).sort((a, b) => a.rank - b.rank);
      const delays = new Array(SHARD_COUNT);
      ranks.forEach((item, order) => {
        delays[item.index] = order / (SHARD_COUNT - 1) * STAGGER_MS;
      });

      state.shards = assignment.map((item, index) => {
        const from = fromPoses[index];
        const flight = instant ? null : {
          from,
          fromNormal: quatRotate(from.q, [0, 0, 1]),
          start: now + delays[index] + (mode === "initial" ? 120 : 0),
          duration: TRANSITION_MS + seeded(index * 4.4 + solid.tris.length) * 260,
          burst: mode === "initial" ? 0.2 : 0.62 + seeded(index * 2.9 + now % 97) * 0.5,
          approach: 0.42 + seeded(index * 6.1) * 0.4,
          axis: normalize([seeded(index * 1.3) - 0.5, seeded(index * 2.7) - 0.5, seeded(index * 3.9) - 0.5]),
          spin: (seeded(index * 5.5) > 0.5 ? 1 : -1) * TAU,
          overshoot: mode !== "initial" && index % 3 === 0,
          fadeIn: mode === "initial",
        };
        return { index, base: item.base, flight };
      });

      state.transition = instant ? null : { end: now + STAGGER_MS + TRANSITION_MS + 400 };
      state.entered = true;
      shell.classList.remove("crystal-awaiting");
      if (instant) {
        lock();
      } else {
        shell.classList.remove("crystal-assembled");
        shell.classList.add("crystal-assembling");
        shell.dataset.assemblyState = "assembling";
        shell.dataset.assemblyProfile = solid.order;
      }
      wake();
    }

    function lock() {
      state.transition = null;
      state.lockPulse = still() ? 0 : 1;
      shell.classList.remove("crystal-assembling", "crystal-awaiting");
      shell.classList.add("crystal-assembled");
      shell.dataset.assemblyState = "locked";
      shell.dispatchEvent(new CustomEvent("crystal:assembled", {
        detail: { shape: state.shape, profile: state.solid.order, solid: state.solid.en },
      }));
    }

    // ------------------------------------------------------------- layout
    function resize() {
      const stickyRect = sticky.getBoundingClientRect();
      const shellRect = shell.getBoundingClientRect();
      if (!stickyRect.width || !stickyRect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, stickyRect.width > 1100 ? 1.6 : 2);
      state.width = stickyRect.width;
      state.height = stickyRect.height;
      state.dpr = dpr;
      canvas.width = Math.round(stickyRect.width * dpr);
      canvas.height = Math.round(stickyRect.height * dpr);
      state.cx = shellRect.left - stickyRect.left + shellRect.width / 2;
      state.cy = shellRect.top - stickyRect.top + shellRect.height / 2;
      state.radius = Math.max(90, Math.min(shellRect.width, shellRect.height) * (stickyRect.width < 760 ? 0.41 : 0.37));
      draw(performance.now(), true);
    }

    // ------------------------------------------------------------ drawing
    const LIGHT = normalize([-0.5, 0.78, 0.62]);
    const HALF = normalize(add(LIGHT, [0, 0, 1]));
    const PEARL = [232, 252, 255];
    const INK = [6, 18, 30];

    function project(point, viewQuat) {
      const v = quatRotate(viewQuat, point);
      const distance = 3.6;
      const scale = state.radius * distance / (distance - v[2]);
      return [state.cx + v[0] * scale, state.cy - v[1] * scale, v[2], v];
    }

    function rgba(color, alpha) {
      return `rgba(${Math.round(color[0])}, ${Math.round(color[1])}, ${Math.round(color[2])}, ${clamp(alpha).toFixed(3)})`;
    }

    function refreshHologram() {
      if (!topicCanvas || !topicCanvas.width || !holoContext) return false;
      const size = holo.width;
      holoContext.globalCompositeOperation = "source-over";
      holoContext.clearRect(0, 0, size, size);
      const sourceSize = Math.min(topicCanvas.width, topicCanvas.height);
      holoContext.drawImage(
        topicCanvas,
        (topicCanvas.width - sourceSize) / 2,
        (topicCanvas.height - sourceSize) / 2,
        sourceSize,
        sourceSize,
        0,
        0,
        size,
        size,
      );
      holoContext.globalCompositeOperation = "destination-in";
      const mask = holoContext.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size / 2);
      mask.addColorStop(0, "rgba(0,0,0,1)");
      mask.addColorStop(1, "rgba(0,0,0,0)");
      holoContext.fillStyle = mask;
      holoContext.fillRect(0, 0, size, size);
      return true;
    }

    function drawFace(face, color) {
      const { screen, normal, alpha, spec, diffuse, fresnel } = face;
      const front = normal[2] > 0;
      const cx = (screen[0][0] + screen[1][0] + screen[2][0]) / 3;
      const cy = (screen[0][1] + screen[1][1] + screen[2][1]) / 3;
      const seam = 0.968;
      const pts = screen.map(([x, y]) => [cx + (x - cx) * seam, cy + (y - cy) * seam]);

      // Light enters at the vertex nearest the light and fades across the facet.
      let lit = 0;
      let litValue = -Infinity;
      face.view.forEach((vertex, index) => {
        const value = dot(vertex, LIGHT);
        if (value > litValue) {
          litValue = value;
          lit = index;
        }
      });
      const opposite = [
        (pts[(lit + 1) % 3][0] + pts[(lit + 2) % 3][0]) / 2,
        (pts[(lit + 1) % 3][1] + pts[(lit + 2) % 3][1]) / 2,
      ];
      const tint = mix3(color, PEARL, 0.28 + diffuse * 0.42 + spec * 0.3);
      const shade = mix3(color, INK, 0.74);
      const fill = front
        ? 0.1 + diffuse * 0.24 + spec * 0.46
        : 0.06 + diffuse * 0.08;
      const gradient = context.createLinearGradient(pts[lit][0], pts[lit][1], opposite[0], opposite[1]);
      gradient.addColorStop(0, rgba(tint, (fill * 1.5 + (front ? 0.05 : 0)) * alpha));
      gradient.addColorStop(1, rgba(shade, (fill * 0.9 + (front ? 0.08 : 0.04)) * alpha));

      context.beginPath();
      context.moveTo(pts[0][0], pts[0][1]);
      context.lineTo(pts[1][0], pts[1][1]);
      context.lineTo(pts[2][0], pts[2][1]);
      context.closePath();
      context.fillStyle = gradient;
      context.fill();

      if (front) {
        const edge = 0.16 + spec * 0.5 + fresnel * 0.26 + state.lockPulse * 0.42;
        if (state.lockPulse > 0.02) {
          context.lineWidth = 3.2;
          context.strokeStyle = rgba(color, state.lockPulse * 0.18 * alpha);
          context.stroke();
        }
        context.lineWidth = 1.1;
        context.strokeStyle = rgba(PEARL, edge * alpha);
        context.stroke();
      } else {
        context.lineWidth = 0.8;
        context.strokeStyle = rgba(color, (0.08 + fresnel * 0.06) * alpha);
        context.stroke();
      }
    }

    function draw(now, force = false) {
      if (!state.width) return;
      context.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      context.clearRect(0, 0, state.width, state.height);
      if (!state.entered || !state.shards.length) return;

      const color = state.color;
      const frame = solidFrame(state.solid);
      const viewQuat = quatMul(
        quatAxisAngle([1, 0, 0], state.pitch + state.pointerPitch),
        quatAxisAngle([0, 1, 0], state.yaw + state.pointerYaw),
      );
      const breathing = still() ? 0 : 1;
      let flying = 0;

      const faces = state.shards.map((shard, index) => {
        const pose = currentPose(shard, now, frame);
        if (shard.flight) flying += 1;
        const normal = quatRotate(pose.q, [0, 0, 1]);
        if (!shard.flight && breathing) {
          pose.c = add(pose.c, mul(normal, 0.011 * Math.sin(now * 0.0014 + index * 0.9)));
        }
        const tri = triangleFromPose(pose);
        const projected = tri.map((vertex) => project(vertex, viewQuat));
        const viewNormal = quatRotate(viewQuat, normal);
        const depth = (projected[0][2] + projected[1][2] + projected[2][2]) / 3;
        return {
          screen: projected.map((point) => [point[0], point[1]]),
          view: projected.map((point) => point[3]),
          depth,
          normal: viewNormal,
          alpha: pose.alpha ?? 1,
          diffuse: Math.max(0, dot(viewNormal, LIGHT)),
          spec: Math.pow(Math.max(0, dot(viewNormal, HALF)), 26),
          fresnel: 1 - Math.abs(viewNormal[2]),
        };
      });

      // Ground shadow and inner glow.
      const r = state.radius;
      context.save();
      const shadow = context.createRadialGradient(state.cx, state.cy + r * 1.16, 0, state.cx, state.cy + r * 1.16, r * 0.95);
      shadow.addColorStop(0, `rgba(0, 0, 0, ${0.42 - flying / SHARD_COUNT * 0.25})`);
      shadow.addColorStop(1, "rgba(0, 0, 0, 0)");
      context.fillStyle = shadow;
      context.translate(state.cx, state.cy + r * 1.16);
      context.scale(1, 0.2);
      context.translate(-state.cx, -(state.cy + r * 1.16));
      context.fillRect(state.cx - r, state.cy + r * 1.16 - r, r * 2, r * 2);
      context.restore();

      const glow = context.createRadialGradient(state.cx, state.cy, 0, state.cx, state.cy, r * 1.5);
      glow.addColorStop(0, rgba(color, 0.15 + state.holoAlpha * 0.08 + state.lockPulse * 0.1));
      glow.addColorStop(1, rgba(color, 0));
      context.fillStyle = glow;
      context.fillRect(state.cx - r * 1.5, state.cy - r * 1.5, r * 3, r * 3);

      // Painter's order, with the hologram as a plane through the centre.
      const items = faces.map((face) => ({ depth: face.depth, face }));
      const holoTarget = state.transition || flying ? 0 : 1;
      state.holoAlpha = mix(state.holoAlpha, holoTarget, holoTarget ? 0.12 : 0.22);
      if (state.holoAlpha > 0.02 && refreshHologram()) items.push({ depth: 0, holo: true });
      items.sort((a, b) => a.depth - b.depth);

      for (const item of items) {
        if (item.holo) {
          const size = r * 1.42;
          context.save();
          context.globalCompositeOperation = "screen";
          context.globalAlpha = state.holoAlpha;
          context.drawImage(holo, state.cx - size / 2, state.cy - size / 2, size, size);
          // A second, additive pass makes the lines glow through the glass.
          context.globalCompositeOperation = "lighter";
          context.globalAlpha = state.holoAlpha * 0.35;
          context.drawImage(holo, state.cx - size / 2, state.cy - size / 2, size, size);
          context.restore();
        } else {
          drawFace(item.face, color);
        }
      }

      if (state.transition && !flying && now >= state.transition.end - 400) lock();
      if (state.lockPulse > 0) state.lockPulse = Math.max(0, state.lockPulse - 0.03);
      state.lastDraw = now;
      if (force) return;
    }

    // ------------------------------------------------------------- loop
    function needsMotion() {
      return Boolean(
        state.visible && state.entered &&
        (state.transition || state.dragging || Math.abs(state.dragYawVelocity) > 0.00001 ||
          state.lockPulse > 0 || Math.abs(state.holoAlpha - (state.transition ? 0 : 1)) > 0.02 ||
          !still()),
      );
    }

    function frameLoop(now) {
      state.raf = 0;
      if (!state.visible) return;
      const dt = Math.min(64, now - (state.lastFrame || now));
      state.lastFrame = now;
      if (!still()) state.spin += dt * SPIN_SPEED;
      if (!state.dragging) {
        state.yaw += state.dragYawVelocity * dt;
        state.dragYawVelocity *= Math.pow(0.94, dt / 16.7);
      }
      state.pointerYaw = mix(state.pointerYaw, state.targetPointerYaw, 0.06);
      state.pointerPitch = mix(state.pointerPitch, state.targetPointerPitch, 0.06);
      const busy = state.transition || state.dragging || state.lockPulse > 0 || Math.abs(state.dragYawVelocity) > 0.0001;
      // Smooth 60fps while shards fly or the user drags; 30fps for the slow idle spin.
      if (busy || now - state.lastDraw >= 32) draw(now);
      if (needsMotion()) state.raf = requestAnimationFrame(frameLoop);
    }

    function wake() {
      if (!state.raf && state.visible) {
        state.lastFrame = performance.now();
        state.raf = requestAnimationFrame(frameLoop);
      } else if (!state.visible) {
        draw(performance.now(), true);
      }
    }

    // ------------------------------------------------------------ inputs
    new MutationObserver(() => {
      const next = prism.dataset.crystalShape || "wave";
      if (next === state.shape && state.entered) return;
      if (!state.entered) {
        state.shape = next;
        state.solid = solids[next] || solids.wave;
        state.color = COLORS[next] || COLORS.wave;
        return;
      }
      forge(next);
    }).observe(prism, { attributes: true, attributeFilter: ["data-crystal-shape"] });

    document.querySelector("#crystal-reshuffle")?.addEventListener("click", () => {
      queueMicrotask(() => {
        if (state.entered && (prism.dataset.crystalShape || "wave") === state.shape) {
          forge(state.shape, { mode: "reshuffle" });
        }
      });
    });

    document.querySelector("#motion-toggle")?.addEventListener("click", () => {
      queueMicrotask(() => {
        if (still() && state.transition) {
          state.shards.forEach((shard) => {
            shard.flight = null;
          });
          lock();
        }
        wake();
      });
    });
    const onMotionPreference = () => wake();
    if (typeof reducedMotion.addEventListener === "function") reducedMotion.addEventListener("change", onMotionPreference);

    if (window.matchMedia("(pointer: fine)").matches) {
      sticky.addEventListener("pointermove", (event) => {
        const rect = sticky.getBoundingClientRect();
        const x = event.clientX - rect.left - state.cx;
        const y = event.clientY - rect.top - state.cy;
        sticky.classList.toggle("crystal-solid-hover", Math.hypot(x, y) < state.radius * 1.05);
        if (state.dragging) {
          const dx = event.clientX - state.dragging.x;
          const dy = event.clientY - state.dragging.y;
          const dt = Math.max(8, event.timeStamp - state.dragging.time);
          state.yaw += dx * 0.0085;
          state.pitch = clamp(state.pitch + dy * 0.006, -0.55, 1.05);
          state.dragYawVelocity = dx * 0.0085 / dt;
          state.dragging = { x: event.clientX, y: event.clientY, time: event.timeStamp };
          return;
        }
        if (still()) return;
        state.targetPointerYaw = clamp(x / Math.max(1, state.width), -0.5, 0.5) * 0.5;
        state.targetPointerPitch = clamp(y / Math.max(1, state.height), -0.5, 0.5) * 0.3;
        wake();
      }, { passive: true });
      sticky.addEventListener("pointerleave", () => {
        state.targetPointerYaw = 0;
        state.targetPointerPitch = 0;
        sticky.classList.remove("crystal-solid-hover");
        wake();
      });
      sticky.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || event.target.closest("button, a, input, label")) return;
        const rect = sticky.getBoundingClientRect();
        const x = event.clientX - rect.left - state.cx;
        const y = event.clientY - rect.top - state.cy;
        if (Math.hypot(x, y) > state.radius * 1.05) return;
        state.dragging = { x: event.clientX, y: event.clientY, time: event.timeStamp };
        sticky.classList.add("crystal-solid-dragging");
        sticky.setPointerCapture?.(event.pointerId);
        wake();
      });
      const endDrag = () => {
        if (!state.dragging) return;
        state.dragging = null;
        sticky.classList.remove("crystal-solid-dragging");
        wake();
      };
      sticky.addEventListener("pointerup", endDrag);
      sticky.addEventListener("pointercancel", endDrag);
    }

    if ("ResizeObserver" in window) new ResizeObserver(resize).observe(sticky);
    addEventListener("resize", resize, { passive: true });

    const enter = () => {
      if (!state.entered) {
        const shape = prism.dataset.crystalShape || state.shape;
        forge(shape, { mode: "initial" });
      } else if ((prism.dataset.crystalShape || "wave") !== state.shape) {
        forge(prism.dataset.crystalShape || "wave");
      }
      wake();
    };

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => {
        const wasVisible = state.visible;
        state.visible = entry.isIntersecting;
        if (state.visible && !wasVisible) {
          resize();
          enter();
        } else if (!state.visible && state.raf) {
          cancelAnimationFrame(state.raf);
          state.raf = 0;
        }
      }, { rootMargin: "-8% 0px -8% 0px", threshold: [0.06, 0.2] }).observe(passage);
    } else {
      state.visible = true;
      resize();
      enter();
    }
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) wake();
    });
    resize();
  }

  if (typeof document === "undefined") return;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
