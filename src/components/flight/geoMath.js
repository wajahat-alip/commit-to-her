import * as THREE from 'three';

export const EARTH_RADIUS = 60.0;

/**
 * Exact equirectangular spherical mapping matching Three.js SphereGeometry UVs (flipY = true):
 * phi = (90 - lat) * DEG2RAD
 * theta = (lon + 180) * DEG2RAD
 * x = -R * sin(phi) * cos(theta)
 * y =  R * cos(phi)
 * z =  R * sin(phi) * sin(theta)
 */
export function latLonToVector3(lat, lon, radius = EARTH_RADIUS) {
  const phi = (90 - lat) * THREE.MathUtils.DEG2RAD;
  const theta = (lon + 180) * THREE.MathUtils.DEG2RAD;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

/**
 * Computes a pure right-handed rotation quaternion for the Earth group so that:
 * - The exact Karachi <-> Faisalabad midpoint (~28.15N, 70.07E) sits centered at World +Y (0, R, 0).
 * - Karachi sits front-left (-X, slightly +Z) and Faisalabad sits slightly deeper right (+X, slightly -Z),
 *   exposing the Arabian Sea coast, Karachi hub, Indus Valley city lights, and Faisalabad right beneath the flight path.
 */
export function computeEarthOrientationQuaternion(karachiCoords, faisalabadCoords) {
  const pKhi = latLonToVector3(karachiCoords.lat, karachiCoords.lon, 1.0).normalize();
  const pLyp = latLonToVector3(faisalabadCoords.lat, faisalabadCoords.lon, 1.0).normalize();

  // Midpoint normal -> mapped to World +Y
  const uY = pKhi.clone().add(pLyp).normalize();

  // Great-circle tangent from Karachi -> Faisalabad orthogonal to uY -> mapped to World +X
  const uRoute = pLyp.clone().sub(pKhi);
  uRoute.addScaledVector(uY, -uRoute.dot(uY)).normalize();

  // Right-handed third axis (uRoute x uY points southeast toward Arabian Sea / camera side -> World +Z)
  const uSide = new THREE.Vector3().crossVectors(uRoute, uY).normalize();

  // Proper orthonormal basis (det = +1); its inverse rotates Earth local vectors into desired World frame
  const basis = new THREE.Matrix4().makeBasis(uRoute, uY, uSide);
  const invBasis = basis.clone().invert();
  const baseQuat = new THREE.Quaternion().setFromRotationMatrix(invBasis);

  // Subtle +12 deg yaw around World +Y for cinematic 3/4 depth along the Indus corridor
  const yawQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.21);
  return yawQuat.multiply(baseQuat);
}

/**
 * Projects a world position cleanly onto the curved Earth surface at a given altitude.
 */
export function pointOnSphereAtAltitude(worldDirOrPos, altitude = 0.0, radius = EARTH_RADIUS) {
  return worldDirOrPos.clone().normalize().multiplyScalar(radius + altitude);
}

/**
 * Slerp along the great-circle arc between two unit vectors on the sphere.
 */
export function slerpUnitVectors(aUnit, bUnit, t) {
  const dot = THREE.MathUtils.clamp(aUnit.dot(bUnit), -1, 1);
  const omega = Math.acos(dot);
  if (omega < 1e-5) return aUnit.clone();
  const sinOmega = Math.sin(omega);
  const wA = Math.sin((1 - t) * omega) / sinOmega;
  const wB = Math.sin(t * omega) / sinOmega;
  return aUnit.clone().multiplyScalar(wA).addScaledVector(bUnit, wB).normalize();
}
