/**
 * Equirectangular projection around a fixed origin. At ~1 km extents the error is well under
 * a centimetre per metre, which is plenty for a walkable campus. x = east, z = south (three.js
 * convention: -z is north).
 */
const R = 6378137;

export class Projection {
  private kx: number;
  private kz: number;
  constructor(readonly lat0: number, readonly lon0: number) {
    const rad = Math.PI / 180;
    this.kx = R * rad * Math.cos(lat0 * rad);
    this.kz = R * rad;
  }
  /** GeoJSON order: [lon, lat] → [x, z] metres. */
  toLocal(lon: number, lat: number): [number, number] {
    return [(lon - this.lon0) * this.kx, -(lat - this.lat0) * this.kz];
  }
  toLonLat(x: number, z: number): [number, number] {
    return [this.lon0 + x / this.kx, this.lat0 - z / this.kz];
  }
}

/** Origin: the State St / S. University intersection, between the Union and UMMA. */
export const ANN_ARBOR = new Projection(42.27485, -83.74025);
