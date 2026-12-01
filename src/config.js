import { DEFAULTS, validateParameters } from './geometry.js';
import { automaticMark } from './branding.js';

export const SCHEMA_VERSION = 2;
export const MODES = { insert: 'Inserto interior rígido', outer: 'Acople exterior rígido', sleeve: 'Exterior con casquillo flexible', slotted: 'Falda ranurada y abrazadera' };
export const V2_DEFAULTS = Object.freeze({
  ...DEFAULTS, schemaVersion: 2, mode: 'insert', shape: 'cylinder', diameterEnd: 40,
  mountLength: 0, skirt: 1.6, opticalDiameter: 0, frameDepth: 0, chamfer: 0,
  stop: 'none', stopPosition: 2, stopThickness: 1, stopOpening: 32, flangeWidth: 2,
  sleeveThickness: 1.2, innerFit: 0.2, outerFit: 0.2, interference: false,
  sleeveFrontGap: 1, sleeveLip: false, lipWidth: 1.5, lipThickness: 1,
  slotCount: 6, slotWidth: 1.2, slotLength: 9, bridge: 2,
  clampPosition: 2, clampWidth: 4, clampRecess: 0,
  lensKnown: false, lensDistance: 15,
  perimeterPolicy: 'clip', residualWidth: 0.8, couponLength: 5,
  mark: true,
});

export function defaultsForMode(mode) {
  if (!Object.hasOwn(MODES, mode)) throw new Error('Tipo de montaje desconocido.');
  return { ...V2_DEFAULTS, mode, ...(mode === 'insert' ? {} : { mountLength: 14, opticalDiameter: 32, frameDepth: 1, chamfer: 0.4 }) };
}

/** Version 1 means the original eight parameters, always an interior insert. */
export function migrateConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Configuración JSON no válida.');
  if (raw.schemaVersion !== undefined && ![1, 2].includes(raw.schemaVersion)) throw new Error('Versión de configuración no compatible.');
  if (raw.schemaVersion !== 2) {
    const result = { ...V2_DEFAULTS };
    for (const key of Object.keys(DEFAULTS)) if (Object.hasOwn(raw, key)) result[key] = raw[key];
    return { config: result, migrated: true, message: 'Formato v1 migrado a v2 como inserto interior, sin falda ni marco adicional. Manada se incluye siempre en el cuerpo.' };
  }
  const result = defaultsForMode(raw.mode);
  for (const key of Object.keys(V2_DEFAULTS)) if (key !== 'mark' && Object.hasOwn(raw, key)) result[key] = raw[key];
  return { config: result, migrated: false, message: 'Configuración v2 cargada. El grabado obligatorio de Manada se calcula automáticamente.' };
}

function range(p, key, min, max, label = key) {
  if (typeof p[key] !== 'number' || !Number.isFinite(p[key]) || p[key] < min || p[key] > max) throw new Error(`${label}: introduce un número entre ${min} y ${max}.`);
}
export function validateConfig(input) {
  const p = migrateConfig(input).config;
  if (!Object.hasOwn(MODES, p.mode)) throw new Error('Montaje no válido.');
  if (!['cylinder', 'cone'].includes(p.shape)) throw new Error('Forma no válida.');
  for (const key of ['interference', 'sleeveLip', 'lensKnown']) if (typeof p[key] !== 'boolean') throw new Error(`${key}: se requiere un valor booleano.`);
  range(p, 'diameter', 5, 150, 'Diámetro de entrada');
  range(p, 'diameterEnd', 5, 150, 'Diámetro de fondo');
  range(p, 'mountLength', 0, 60, 'Longitud útil de acople');
  range(p, 'skirt', 0.4, 8, 'Espesor radial de falda');
  range(p, 'opticalDiameter', 0, 145, 'Paso óptico');
  range(p, 'frameDepth', 0, 10, 'Espesor axial adicional del marco frontal');
  range(p, 'chamfer', 0, 3, 'Chaflán axial/radial');
  range(p, 'clearance', 0, 3, 'Holgura diametral');
  range(p, 'couponLength', 1, 15, 'Longitud solicitada de probeta');
  if (!['clip', 'close'].includes(p.perimeterPolicy)) throw new Error('Tratamiento perimetral no válido.');
  range(p, 'residualWidth', 0.1, 5, 'Anchura mínima de hueco parcial');
  const isInsert = p.mode === 'insert', flexible = p.mode === 'sleeve';
  if (!isInsert && p.mountLength < 3) throw new Error('El acople exterior requiere al menos 3 mm de falda libre.');
  if (p.shape === 'cone' && p.mountLength < 1) throw new Error('La conicidad requiere una longitud útil de al menos 1 mm.');
  if (p.chamfer && (!p.mountLength || p.chamfer >= p.mountLength / 2)) throw new Error('El chaflán debe ser menor que la mitad de la longitud de acople.');
  if (p.lensKnown) range(p, 'lensDistance', 0.2, 200, 'Separación axial lente–rejilla');
  let sleeveInnerEntrance, sleeveInnerEnd, sleeveOuterEntrance, sleeveOuterEnd;
  const end = p.shape === 'cone' ? p.diameterEnd : p.diameter;
  let fitEntrance = isInsert ? p.diameter - p.clearance : p.diameter + p.clearance;
  let fitEnd = isInsert ? end - p.clearance : end + p.clearance;
  if (flexible) {
    range(p, 'sleeveThickness', 0.4, 6, 'Espesor radial del casquillo');
    range(p, 'innerFit', -2, 3, 'Ajuste diametral interior del casquillo');
    range(p, 'outerFit', -2, 3, 'Ajuste diametral exterior del casquillo');
    range(p, 'sleeveFrontGap', 0.3, p.mountLength - 1, 'Separación axial casquillo–rejilla');
    if (p.chamfer > p.sleeveThickness - 0.25 || p.chamfer >= (p.mountLength - p.sleeveFrontGap) / 2) throw new Error('El chaflán de entrada del casquillo debe dejar 0,25 mm de pared y ser menor que la mitad de su longitud.');
    if ((p.innerFit < 0 || p.outerFit < 0) && !p.interference) throw new Error('Activa «Interferencia intencionada» para utilizar ajustes negativos del casquillo.');
    sleeveInnerEntrance = p.diameter + p.innerFit; sleeveInnerEnd = end + p.innerFit;
    sleeveOuterEntrance = sleeveInnerEntrance + 2 * p.sleeveThickness;
    sleeveOuterEnd = sleeveInnerEnd + 2 * p.sleeveThickness;
    fitEntrance = sleeveOuterEntrance + p.outerFit; fitEnd = sleeveOuterEnd + p.outerFit;
    if (Math.min(sleeveInnerEntrance, sleeveInnerEnd, fitEntrance, fitEnd) <= 0) throw new Error('Los ajustes anulan un diámetro funcional.');
    if (p.outerFit <= -2 * p.sleeveThickness) throw new Error('La interferencia exterior consume todo el espesor del casquillo.');
    if (p.sleeveLip) {
      range(p, 'lipWidth', 0.3, 5, 'Proyección radial de pestaña');
      range(p, 'lipThickness', 0.4, 4, 'Espesor axial de pestaña');
      if (p.lipThickness > p.mountLength - p.sleeveFrontGap) throw new Error('La pestaña excede la longitud del casquillo.');
      if (p.lipWidth <= p.outerFit / (2 * Math.cos(Math.PI / p.segments)) + p.chamfer + 0.2) throw new Error('La pestaña debe sobresalir al menos 0,2 mm más allá de la entrada de la falda para actuar como tope.');
    }
  }
  // New exterior bores are specified across flats; insert OD remains at vertices,
  // preserving v1 exactly. See architecture for polygon tolerances.
  const cos = Math.cos(Math.PI / p.segments);
  const fitAt = z => {
    const u = p.mountLength ? Math.max(0, Math.min(1, (z + p.mountLength) / p.mountLength)) : 1;
    return isInsert ? fitEnd + (fitEntrance - fitEnd) * u : fitEntrance + (fitEnd - fitEntrance) * u;
  };
  const innerAt = z => isInsert ? fitAt(z) / 2 * cos - p.skirt : fitAt(z) / (2 * cos);
  const outerAt = z => isInsert ? fitAt(z) / 2 : (innerAt(z) + p.skirt) / cos;
  if (p.mountLength && Math.min(innerAt(-p.mountLength), innerAt(0)) <= 0.3) throw new Error('La falda no deja un paso interior positivo.');
  if (p.chamfer > p.skirt - 0.25) throw new Error('El chaflán debe dejar al menos 0,25 mm de falda en la entrada.');
  const radius = outerAt(0);
  const maxOpeningRadius = radius * cos - p.rim;
  // Nest the clipping polygon within the inscribed bore circle. This preserves
  // the optical path throughout the cone and avoids coincident cutter edges.
  let autoRadius = p.mountLength ? Math.min(maxOpeningRadius, innerAt(-p.mountLength) * cos, innerAt(0) * cos) : maxOpeningRadius;
  if (flexible) autoRadius = Math.min(autoRadius, Math.min(sleeveInnerEntrance, sleeveInnerEnd) / 2);
  if (p.stop === 'shoulder') autoRadius = Math.min(autoRadius, p.stopOpening / 2);
  const openingRadius = p.opticalDiameter === 0 ? autoRadius : p.opticalDiameter / (2 * cos);
  // Validate the original fields using the derived grid diameter without changing their semantics.
  const gridInput = { ...p, diameter: radius * 2 + p.clearance, openingRadius };
  // Derived outside diameter may exceed the 150 mm limit on the measured surface.
  validateParameters(gridInput, { maxDiameter: 200 });
  if (openingRadius > maxOpeningRadius + 1e-7) throw new Error('El paso óptico configurado no cabe dejando el espesor radial del marco.');
  if (p.mountLength && openingRadius > Math.min(innerAt(-p.mountLength), innerAt(0)) * cos + 1e-7) throw new Error('El paso óptico no cabe dentro de la circunferencia inscrita de la falda. Reduce el paso previsto para conservar la transición poligonal.');
  if (p.hexSize / Math.sqrt(3) > openingRadius * cos) throw new Error('El paso óptico no deja una celda central completa.');
  const opticalFree = 2 * openingRadius * cos;
  if (p.mountLength && Math.min(innerAt(-p.mountLength), innerAt(0)) * 2 * cos < opticalFree - 1e-7) throw new Error('La falda invade el paso óptico previsto. Reduce el paso libre o el espesor de falda.');
  if (flexible && Math.min(sleeveInnerEntrance, sleeveInnerEnd) * cos < opticalFree - 1e-7) throw new Error('El casquillo invade el paso óptico previsto.');
  if (!['none', 'shoulder', 'flange'].includes(p.stop)) throw new Error('Tipo de apoyo no válido.');
  if (p.stop !== 'none') {
    if ((isInsert && p.stop !== 'flange') || (!isInsert && p.stop !== 'shoulder')) throw new Error('Ese apoyo no corresponde al tipo de montaje.');
    range(p, 'stopPosition', 0.4, p.mountLength, 'Posición del apoyo desde Z=0 hacia atrás');
    range(p, 'stopThickness', 0.4, 5, 'Espesor axial del apoyo');
    if (p.stopThickness > p.stopPosition) throw new Error('El apoyo debe quedar dentro del tramo de acople.');
    if (p.stopPosition > p.mountLength - p.chamfer) throw new Error('El apoyo interfiere con la entrada achaflanada.');
    if (p.stop === 'shoulder') {
      range(p, 'stopOpening', 1, 145, 'Paso del hombro');
      const available = Math.min(innerAt(-p.stopPosition), innerAt(-p.stopPosition + p.stopThickness)) * 2 * cos;
      if (p.stopOpening < opticalFree - 1e-7 || p.stopOpening > available - 0.6) throw new Error('El hombro debe respetar el paso óptico y sobresalir al menos 0,3 mm radialmente.');
      if (flexible && p.sleeveFrontGap < p.stopPosition + 0.2) throw new Error('El hombro interfiere axialmente con el casquillo; aumenta su separación frontal.');
    } else range(p, 'flangeWidth', 0.4, 8, 'Proyección radial del reborde');
    if (p.lensKnown && p.lensDistance >= p.stopPosition - p.stopThickness && p.lensDistance <= p.stopPosition) throw new Error('El plano de referencia de la lente cruza el apoyo axial. Revisa las medidas.');
  }
  if (p.mode === 'slotted') {
    range(p, 'slotCount', 2, 16, 'Número de ranuras');
    if (!Number.isInteger(p.slotCount)) throw new Error('El número de ranuras debe ser entero.');
    range(p, 'slotWidth', 0.4, 5, 'Anchura de ranura'); range(p, 'slotLength', p.slotWidth, 55, 'Longitud total de ranura');
    range(p, 'bridge', 1, 10, 'Puente continuo mínimo');
    if (p.slotLength > p.mountLength - p.bridge) throw new Error('Las ranuras deben conservar el puente continuo mínimo junto a la rejilla.');
    if (p.slotWidth + 0.8 >= 2 * Math.PI * Math.min(innerAt(-p.mountLength), innerAt(0)) / p.slotCount) throw new Error('Ranuras demasiado anchas: no queda sector de falda suficiente.');
    range(p, 'clampPosition', 0, p.mountLength, 'Posición de abrazadera desde extremo libre');
    range(p, 'clampWidth', 0.5, 15, 'Anchura de abrazadera'); range(p, 'clampRecess', 0, p.skirt - 0.4, 'Rebaje radial de abrazadera');
    if (p.clampPosition < p.chamfer || p.clampPosition + p.clampWidth > p.slotLength - p.slotWidth / 2) throw new Error('La zona de abrazadera debe quedar fuera del chaflán y dentro de la parte recta ranurada.');
    if (p.stop !== 'none' && p.stopPosition > p.mountLength - p.slotLength - 0.2) throw new Error('El hombro debe quedar en la zona continua, separado de las ranuras.');
  }
  Object.assign(p, automaticMark({ height: p.height, radius, openingRadius, cos }));
  return { p, gridInput, fitEntrance, fitEnd, fitAt, innerAt, outerAt, openingRadius, opticalFree,
    sleeveInnerEntrance, sleeveInnerEnd, sleeveOuterEntrance, sleeveOuterEnd,
    totalLength: p.mountLength + p.height + p.frameDepth + (flexible && p.sleeveLip ? p.lipThickness : 0), cos };
}
