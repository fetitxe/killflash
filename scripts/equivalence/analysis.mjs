import assert from 'node:assert/strict';

// Keep the historical 9° signature intact. Hash full maps separately, including
// the ordered loss breakdown, visible polygons, hidden cells and displacement.
export function exerciseAnalysis(model, audit, digest) {
  const { travel } = model.audit;
  const queries = [
    { angle: 0, azimuth: 0 },
    { angle: 9, azimuth: 127 },
    { angle: audit.cutoff * 0.999, azimuth: 30 + model.parameters.rotation },
    { angle: audit.cutoff, azimuth: 315 },
  ];
  if (travel) {
    for (const axial of [travel.low < 0 ? -100 : 0, 100]) {
      for (const direction of [0, 143, 270])
        queries.push({ angle: direction ? 9 : 0, azimuth: 37, radial: 100, axial, direction });
    }
  }
  const maps = queries.map(options => {
    const m = audit.measure(options);
    assert.ok(0 <= m.net && m.net <= m.angular && m.angular <= m.open && m.open <= m.aperture);
    assert.ok(m.hidden >= 0 && m.hidden <= m.total && m.gridHidden >= 0 && m.gridHidden <= m.total);
    assert.ok(m.losses.every(l => l.area >= 0 && Number.isFinite(l.area)));
    if (travel) {
      assert.ok(m.offset.z >= travel.low - 1e-10 && m.offset.z <= travel.high + 1e-10);
      assert.ok(Math.hypot(m.offset.x, m.offset.y) <= travel.radial + 1e-10);
    }
    return digest(m);
  });
  const shifted = travel && audit.curve(queries.at(-1));
  if (shifted) assert.ok(shifted.every(s => 0 <= s.net && s.net <= s.angular));
  return { maps, shifted: shifted ? digest(shifted) : null,
    coupon: digest([model.couponDescription, model.coupons.map(p => [p.id, p.bounds, p.volume, p.longitudinal])]) };
}
