import { createSection, polygonArea, validateMesh } from './geometry.js';
import { validateConfig, MODES } from './config.js';
import { manadaSection } from './branding.js';
import { PALETTE } from './palette.js';

/** Every native handle, including transforms and slices, is owned until finally. */
export function generateAssembly(wasm, input) {
  const d = validateConfig(input), { p, cos } = d;
  const allocated = [];
  const own = object => { allocated.push(object); return object; };
  const cross = polygons => own(new wasm.CrossSection(polygons, 'Positive'));
  const revolve = profile => {
    const points = polygonArea(profile) < 0 ? [...profile].reverse() : profile;
    return own(cross([points]).revolve(p.segments));
  };
  const subtract = (a, b) => own(a.subtract(b));
  const ring = (z0, z1, inner0, inner1, outer0, outer1) => revolve([[inner0, z0], [outer0, z0], [outer1, z1], [inner1, z1]]);
  function exportPiece(solid, id, label, color) {
    if (solid.status() !== 'NoError' || solid.isEmpty()) throw new Error(`${label}: el motor no ha producido un sólido válido.`);
    const raw = solid.getMesh();
    const positions = new Float32Array(raw.numVert * 3);
    for (let i = 0; i < raw.numVert; i++) positions.set(raw.vertProperties.subarray(i * raw.numProp, i * raw.numProp + 3), i * 3);
    const indices = new Uint32Array(raw.triVerts);
    const volume = validateMesh(positions, indices);
    // Independent comparison after float32 conversion, on the final boolean solid.
    if (Math.abs(volume - solid.volume()) > Math.max(0.01, volume * 1e-4)) throw new Error(`${label}: pérdida de precisión en la malla exportada.`);
    const plan = own(solid.project()).toPolygons();
    const rotated = own(solid.rotate([90, 0, 0]));
    const longitudinal = own(rotated.slice(0)).toPolygons(); // local Y = -Z
    return { id, label, color, positions, indices, volume, triangles: indices.length / 3,
      bounds: solid.boundingBox(), plan, longitudinal };
  }
  try {
    const section = createSection(d.gridInput, { maxDiameter: 200 });
    const sheet = subtract(cross([section.outer]), cross(section.holes));
    let body = own(sheet.extrude(p.height));
    const expected = (polygonArea(section.outer) - section.holes.reduce((v, h) => v + polygonArea(h), 0)) * p.height;
    if (Math.abs(body.volume() - expected) > Math.max(0.01, expected * 1e-4)) throw new Error('La rejilla no coincide con la sección calculada.');
    const frontProfile = [
      [d.outerAt(0), p.height + p.frameDepth],
      // Circumscribe the grid clipping circle: this collar never clips another
      // sliver from a perimeter aperture and still preserves the radial frame.
      ...(p.frameDepth ? [[d.openingRadius / cos, p.height + p.frameDepth], [d.openingRadius / cos, p.height]] : []),
      [0, p.height], [0, 0],
    ];
    if (!p.mountLength && p.frameDepth) {
      const blank = revolve([[d.outerAt(0), 0], ...frontProfile]);
      body = subtract(blank, own(cross(section.holes).extrude(p.height)));
    }

    let mount;
    if (p.mountLength > 0) {
      const z0 = -p.mountLength;
      const nodes = new Set([z0, 0]);
      if (p.chamfer) nodes.add(z0 + p.chamfer);
      const supportA = -p.stopPosition, supportB = supportA + p.stopThickness;
      if (p.stop !== 'none') { nodes.add(supportA); nodes.add(supportB); }
      let grooveStart, grooveEnd, ramp;
      if (p.mode === 'slotted' && p.clampRecess > 0) {
        grooveStart = z0 + p.clampPosition; grooveEnd = grooveStart + p.clampWidth;
        ramp = Math.min(0.5, p.clampWidth / 4);
        [grooveStart, grooveStart + ramp, grooveEnd - ramp, grooveEnd].forEach(z => nodes.add(z));
      }
      const sorted = [...nodes].sort((a, b) => a - b);
      const outside = [], inside = [];
      for (const z of sorted) {
        const bevel = p.chamfer ? Math.max(0, p.chamfer - (z - z0)) : 0;
        const recess = grooveStart === undefined ? 0 : p.clampRecess * Math.max(0, Math.min(1, (z - grooveStart) / ramp, (grooveEnd - z) / ramp));
        const out = d.outerAt(z) - (p.mode === 'insert' ? bevel : 0) - recess;
        const inn = d.innerAt(z) + (p.mode !== 'insert' ? bevel : 0);
        if (p.stop === 'flange' && z === supportA) outside.push([out, z], [out + p.flangeWidth, z]);
        else if (p.stop === 'flange' && z === supportB) outside.push([out + p.flangeWidth, z], [out, z]);
        else outside.push([out + (p.stop === 'flange' && z > supportA && z < supportB ? p.flangeWidth : 0), z]);
        const shoulderRadius = p.stopOpening / (2 * cos);
        if (p.stop === 'shoulder' && z === supportA) inside.push([inn, z], [shoulderRadius, z]);
        else if (p.stop === 'shoulder' && z === supportB) inside.push([shoulderRadius, z], ...(z === 0 ? [] : [[inn, z]]));
        else inside.push([p.stop === 'shoulder' && z > supportA && z < supportB ? shoulderRadius : inn, z]);
      }
      mount = revolve([...outside, ...inside.reverse()]);
      // A single revolved blank avoids almost-coincident trig coordinates at the
      // grid/skirt seam. Only the hex apertures are subtracted from this blank.
      const blank = revolve([...outside, ...frontProfile, ...inside]);
      body = subtract(blank, own(cross(section.holes).extrude(p.height)));
      if (p.mode === 'slotted') {
        const r = p.slotWidth / 2, end = z0 + p.slotLength - r;
        const profile = [[-r, z0 - 1], [r, z0 - 1]];
        for (let i = 0; i <= 16; i++) {
          const angle = Math.PI * i / 16;
          profile.push([r * Math.cos(angle), end + r * Math.sin(angle)]);
        }
        const radial = own(cross([profile]).extrude(Math.max(d.outerAt(z0), d.outerAt(0)) + 2));
        const cutter = own(radial.transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1]));
        for (let i = 0; i < p.slotCount; i++) {
          const rotated = own(cutter.rotate([0, 0, 360 * i / p.slotCount]));
          mount = subtract(mount, rotated); body = subtract(body, rotated);
        }
      }
    }
    let sleeve;
    if (p.mode === 'sleeve') {
      const inner = z => {
        const u = (z + p.mountLength) / p.mountLength;
        return (d.sleeveInnerEntrance + (d.sleeveInnerEnd - d.sleeveInnerEntrance) * u) / (2 * cos);
      };
      const outer = z => inner(z) + p.sleeveThickness / cos;
      const a = -p.mountLength, b = -p.sleeveFrontGap;
      const start = p.sleeveLip ? a - p.lipThickness : a;
      const outside = [...(p.sleeveLip ? [[outer(a) + p.lipWidth, start], [outer(a) + p.lipWidth, a]] : []), [outer(a), a], [outer(b), b]];
      const nodes = [...new Set([start, a, Math.min(b, start + p.chamfer), b])].sort((x, y) => x - y);
      const inside = nodes.map(z => [inner(Math.max(a, z)) + Math.max(0, p.chamfer - (z - start)), z]);
      sleeve = revolve([...outside, ...inside.reverse()]);
    }
    {
      // Mandatory product signature; no UI or imported configuration can skip it.
      // The planar silhouette is projected toward -Y and clipped to a radial
      // shell. It removes material only from the grid's exterior, Z=0..H,
      // leaving all optical apertures and the coupling/sleeve untouched.
      const radius = d.outerAt(0);
      const profile = cross([manadaSection(p.markHeight)]);
      const prism = own(own(own(profile.extrude(radius + 1)).rotate([90, 0, 0])).translate([0, 0, p.height / 2]));
      const shell = ring(0, p.height, radius - p.markDepth, radius - p.markDepth, radius + 1, radius + 1);
      const engraving = own(prism.intersect(shell));
      if (engraving.isEmpty()) throw new Error('La marca no intersecta el lateral. Revisa sus dimensiones.');
      body = subtract(body, engraving);
    }
    const components = [exportPiece(body, 'body', 'Cuerpo rígido', PALETTE.mineral)];
    if (sleeve) components.push(exportPiece(sleeve, 'sleeve', 'Casquillo flexible', PALETTE.olive));

    // Cylinders can be sampled at the mouth. Cones, slots and stops need their
    // full functional length: shortening them would change contact or connectivity.
    const fullContact = p.shape === 'cone' || p.mode === 'slotted' || p.stop !== 'none';
    let couponBody, couponSleeve, couponSpan;
    if (mount) {
      couponSpan = fullContact ? p.mountLength : Math.min(p.mountLength, Math.max(p.couponLength, p.chamfer + 0.5));
      const a = -p.mountLength - (p.sleeveLip && sleeve ? p.lipThickness : 0), b = -p.mountLength + couponSpan;
      const clip = own(own(wasm.Manifold.cube([400, 400, b - a])).translate([-200, -200, a]));
      couponBody = own(mount.intersect(clip));
      if (sleeve) couponSleeve = own(sleeve.intersect(clip));
    } else {
      couponSpan = Math.min(p.height, p.couponLength);
      couponBody = ring(0, couponSpan, d.openingRadius, d.openingRadius, d.outerAt(0), d.outerAt(0));
    }
    const coupons = [exportPiece(couponBody, 'body', 'Probeta · cuerpo rígido', PALETTE.mineral)];
    if (couponSleeve) coupons.push(exportPiece(couponSleeve, 'sleeve', 'Probeta · casquillo', PALETTE.olive));
    const notes = [p.mode === 'insert' ? 'Inserto: el diámetro medido es INTERIOR. La holgura diametral se resta.' : 'Exterior: el diámetro medido es EXTERIOR. Una holgura positiva no asegura retención por fricción.',
      'Geometría nominal en mm. Ajuste, deformación, resistencia y viñeteo requieren comprobación física.'];
    notes.push(`Manada · ALPHA TACTICAL: grabado obligatorio y automático de ${Number(p.markHeight.toFixed(3))} mm de alto y ${Number(p.markDepth.toFixed(3))} mm de profundidad nominal en Z=0..H, cara −Y. Incluido en el STL del cuerpo principal; casquillo y probetas son piezas técnicas sin marca.`);
    if (p.mode === 'sleeve') notes.push(p.interference && (p.innerFit < 0 || p.outerFit < 0) ? 'INTERFERENCIA INTENCIONADA: las superficies nominales pueden solaparse en el conjunto. No se simula compresión ni se garantiza aptitud de ningún material.' : 'El espesor del casquillo es nominal sin comprimir; no se aplica compensación de material.');
    if (p.mode === 'slotted') notes.push('Las ranuras conservan una raíz continua. El rango de cierre no está calculado. La zona de abrazadera es una referencia; no se exporta una abrazadera.');
    const diameter = Math.max(...components.flatMap(c => [c.bounds.max[0] - c.bounds.min[0], c.bounds.max[1] - c.bounds.min[1]]));
    const minZ = Math.min(...components.map(c => c.bounds.min[2])), maxZ = Math.max(...components.map(c => c.bounds.max[2]));
    return { parameters: p, components, coupons, stats: { diameter, height: p.height, mountLength: p.mountLength,
      totalLength: maxZ - minZ, minZ, maxZ, cells: section.holes.length, closedResiduals: section.closedResiduals,
      volume: components.reduce((s, c) => s + c.volume, 0), triangles: components.reduce((s, c) => s + c.triangles, 0) },
      dimensions: { mode: MODES[p.mode], fitEntrance: d.fitEntrance, fitEnd: d.fitEnd,
        opticalFree: d.opticalFree, skirtOuterEntrance: 2 * d.outerAt(-p.mountLength), skirtOuterEnd: 2 * d.outerAt(0),
        sleeveInnerEntrance: d.sleeveInnerEntrance,
        sleeveInnerEnd: p.mode === 'sleeve' ? d.sleeveInnerEntrance + (d.sleeveInnerEnd - d.sleeveInnerEntrance) * (1 - p.sleeveFrontGap / p.mountLength) : undefined,
        sleeveOuterEntrance: d.sleeveOuterEntrance,
        sleeveOuterEnd: p.mode === 'sleeve' ? d.sleeveOuterEntrance + (d.sleeveOuterEnd - d.sleeveOuterEntrance) * (1 - p.sleeveFrontGap / p.mountLength) : undefined,
        taperDegrees: p.shape === 'cone' ? Math.atan((p.diameterEnd - p.diameter) / (2 * p.mountLength)) * 180 / Math.PI : 0 },
      notes, couponDescription: fullContact ? `Se conserva toda la longitud funcional (${p.mountLength} mm), sin rejilla: acortar el cono, las ranuras o el apoyo alteraría el contacto o separaría sectores. No comprueba resistencia ni el comportamiento óptico.` : `Banda de ${couponSpan} mm en el extremo libre, con el mismo ajuste, espesor y entrada. No comprueba retención axial, longitud completa ni óptica.` };
  } finally {
    for (const object of allocated.reverse()) object.delete();
  }
}
