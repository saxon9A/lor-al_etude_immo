// Projection commune à la maquette (scripts/geo.mjs) et à la scène. 1 unité = 100 km.
import { geoConicConformal } from 'd3-geo'

export const CADRE = [[-29, -29], [30, 26]]
export const projection = () =>
  geoConicConformal().rotate([-11, 0]).center([0, 49]).parallels([38, 58]).scale(63.71).translate([0, 0]).precision(0.02)

const p = projection()
export const versXZ = (lat, lon) => p([lon, lat])
