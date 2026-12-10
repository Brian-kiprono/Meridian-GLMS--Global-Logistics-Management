export interface GeoFeature<G> {
  type: 'Feature';
  properties: Record<string, string | number>;
  geometry: G;
}

export interface GeoLineString {
  type: 'LineString';
  coordinates: Array<[number, number]>;
}

export interface GeoMultiLineString {
  type: 'MultiLineString';
  coordinates: Array<Array<[number, number]>>;
}

export interface GeoPolygon {
  type: 'Polygon';
  coordinates: Array<Array<[number, number]>>;
}

export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number];
}

export interface GeoFeatureCollection<G> {
  type: 'FeatureCollection';
  features: Array<GeoFeature<G>>;
}

/**
 * Splits polylines that cross the 180°/-180° antimeridian (e.g. Yokohama -> Los Angeles)
 * into separate contiguous GeoJSON LineString segments so routes never draw backwards across the globe.
 */
export function splitAntimeridianPath(coordinates: Array<[number, number]>): Array<Array<[number, number]>> {
  if (coordinates.length === 0) return [];
  const segments: Array<Array<[number, number]>> = [[coordinates[0]]];

  for (let i = 1; i < coordinates.length; i++) {
    const [lng1, lat1] = coordinates[i - 1];
    const [lng2, lat2] = coordinates[i];
    const delta = lng2 - lng1;

    if (Math.abs(delta) > 180) {
      // Unwrap destination longitude across +-180 to compute exact crossing latitude
      const adjustedLng2 = delta > 0 ? lng2 - 360 : lng2 + 360;
      const crossLng1 = delta > 0 ? -180 : 180;
      const crossLng2 = -crossLng1;
      const t = (crossLng1 - lng1) / (adjustedLng2 - lng1);
      const crossLat = lat1 + t * (lat2 - lat1);

      segments[segments.length - 1].push([crossLng1, Number(crossLat.toFixed(4))]);
      segments.push([[crossLng2, Number(crossLat.toFixed(4))], [lng2, lat2]]);
    } else {
      segments[segments.length - 1].push([lng2, lat2]);
    }
  }

  return segments;
}

/**
 * Simplified Natural Earth 110m landmass polygons so the map always displays crisp continents
 * and coastlines in both offline MapLibre styles and the SVG vector fallback.
 */
export const WORLD_LAND_GEOJSON: GeoFeatureCollection<GeoPolygon> = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'North America' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-168.0, 65.6],
            [-164.0, 55.0],
            [-152.0, 60.0],
            [-138.0, 59.0],
            [-130.0, 54.0],
            [-124.5, 48.4],
            [-124.3, 40.4],
            [-120.6, 34.5],
            [-117.1, 32.5],
            [-110.0, 23.0],
            [-105.5, 20.5],
            [-96.0, 15.8],
            [-87.5, 13.0],
            [-83.0, 9.5],
            [-77.5, 8.5],
            [-80.0, 9.4],
            [-83.5, 10.8],
            [-83.4, 15.0],
            [-88.0, 16.0],
            [-87.0, 21.5],
            [-90.5, 21.0],
            [-96.0, 19.2],
            [-97.2, 26.0],
            [-94.0, 29.5],
            [-89.0, 29.1],
            [-84.0, 30.0],
            [-81.8, 25.0],
            [-80.1, 25.8],
            [-81.4, 30.7],
            [-75.5, 35.2],
            [-74.0, 40.5],
            [-70.0, 41.7],
            [-66.0, 44.5],
            [-60.0, 46.5],
            [-53.0, 47.0],
            [-55.5, 52.0],
            [-64.0, 60.0],
            [-79.0, 62.5],
            [-78.0, 52.0],
            [-94.0, 58.5],
            [-90.0, 64.0],
            [-81.0, 69.5],
            [-95.0, 72.0],
            [-124.0, 71.0],
            [-156.5, 71.3],
            [-166.0, 68.5],
            [-168.0, 65.6],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Greenland' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-44.0, 60.0],
            [-52.0, 64.0],
            [-56.0, 72.0],
            [-70.0, 77.0],
            [-55.0, 82.0],
            [-28.0, 83.2],
            [-18.0, 77.0],
            [-22.0, 70.0],
            [-36.0, 65.0],
            [-44.0, 60.0],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Caribbean' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-84.9, 21.8],
            [-79.0, 23.1],
            [-74.2, 20.2],
            [-77.5, 19.9],
            [-82.8, 22.0],
            [-84.9, 21.8],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'South America' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-77.5, 8.5],
            [-75.5, 10.8],
            [-71.5, 12.2],
            [-62.0, 10.6],
            [-52.0, 4.5],
            [-49.0, 0.0],
            [-35.0, -5.8],
            [-34.8, -8.0],
            [-38.5, -13.0],
            [-41.0, -22.0],
            [-48.0, -25.5],
            [-53.4, -33.7],
            [-58.0, -34.6],
            [-62.0, -40.5],
            [-67.0, -46.0],
            [-68.5, -52.5],
            [-67.2, -55.5],
            [-74.5, -52.5],
            [-74.0, -43.0],
            [-71.6, -33.0],
            [-70.3, -18.5],
            [-77.2, -12.0],
            [-81.3, -4.7],
            [-79.9, -2.2],
            [-77.8, 4.0],
            [-77.5, 8.5],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Great Britain' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-5.6, 50.1],
            [-3.0, 51.4],
            [-4.8, 55.0],
            [-5.8, 58.4],
            [-2.0, 57.6],
            [1.7, 52.5],
            [1.4, 51.2],
            [-1.3, 50.7],
            [-5.6, 50.1],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Ireland' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-10.2, 51.7],
            [-9.8, 54.4],
            [-6.1, 55.2],
            [-6.2, 52.2],
            [-10.2, 51.7],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Africa' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-5.8, 35.8],
            [10.2, 37.2],
            [11.5, 33.0],
            [25.0, 31.6],
            [32.3, 31.2],
            [34.5, 28.0],
            [43.3, 12.6],
            [51.3, 11.9],
            [45.3, 2.0],
            [40.5, -4.5],
            [40.6, -15.0],
            [35.4, -20.0],
            [32.9, -26.0],
            [28.0, -33.0],
            [18.4, -34.4],
            [14.5, -22.9],
            [12.0, -15.0],
            [9.4, 0.4],
            [8.5, 4.5],
            [2.0, 6.3],
            [-7.6, 4.4],
            [-13.5, 9.5],
            [-17.5, 14.7],
            [-16.0, 21.0],
            [-9.6, 30.4],
            [-5.8, 35.8],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Madagascar' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [44.0, -25.1],
            [43.3, -20.0],
            [49.3, -12.0],
            [50.4, -15.5],
            [47.5, -25.0],
            [44.0, -25.1],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Eurasia' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-9.4, 38.7],
            [-9.3, 43.0],
            [-2.0, 43.4],
            [-4.6, 48.4],
            [1.6, 51.0],
            [4.1, 52.0],
            [8.5, 53.9],
            [8.1, 57.0],
            [10.7, 57.7],
            [12.5, 55.6],
            [10.5, 59.0],
            [5.0, 60.5],
            [11.0, 65.0],
            [25.8, 71.1],
            [40.0, 67.5],
            [44.0, 66.0],
            [60.0, 69.5],
            [72.0, 73.0],
            [104.0, 77.6],
            [135.0, 71.5],
            [170.0, 69.5],
            [179.9, 66.0],
            [170.0, 60.5],
            [162.0, 55.0],
            [156.7, 51.0],
            [141.0, 53.5],
            [135.5, 44.0],
            [129.0, 35.1],
            [126.5, 37.5],
            [124.0, 40.0],
            [119.5, 39.0],
            [122.0, 37.0],
            [121.9, 31.2],
            [121.5, 25.0],
            [114.2, 22.3],
            [108.5, 20.5],
            [109.2, 12.0],
            [105.0, 8.6],
            [100.5, 13.5],
            [103.8, 1.3],
            [100.1, 5.4],
            [96.2, 16.5],
            [92.0, 21.0],
            [86.5, 20.5],
            [80.3, 13.1],
            [77.5, 8.1],
            [72.8, 19.0],
            [68.5, 23.0],
            [62.0, 25.2],
            [56.5, 26.5],
            [55.0, 25.0],
            [51.5, 25.5],
            [48.5, 29.8],
            [56.2, 26.2],
            [59.8, 22.5],
            [54.0, 17.0],
            [43.4, 12.7],
            [39.0, 21.5],
            [34.9, 29.5],
            [32.6, 31.2],
            [35.9, 36.8],
            [27.0, 38.4],
            [26.2, 40.1],
            [23.7, 37.9],
            [22.5, 36.5],
            [19.5, 40.5],
            [13.8, 45.6],
            [18.2, 40.1],
            [15.6, 38.0],
            [12.3, 41.9],
            [9.0, 44.4],
            [5.3, 43.3],
            [3.2, 42.4],
            [-0.4, 38.5],
            [-5.6, 36.0],
            [-9.4, 38.7],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Eurasia-East-Tip' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-179.9, 66.0],
            [-171.0, 66.0],
            [-179.9, 64.5],
            [-179.9, 66.0],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Sri Lanka' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [79.7, 9.7],
            [81.8, 7.5],
            [80.5, 6.0],
            [79.8, 7.0],
            [79.7, 9.7],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Japan' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [130.5, 31.5],
            [130.2, 33.8],
            [135.5, 34.7],
            [139.8, 35.4],
            [141.0, 38.5],
            [141.8, 45.4],
            [145.5, 43.3],
            [141.5, 41.2],
            [136.5, 33.5],
            [130.5, 31.5],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Taiwan' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [120.2, 22.0],
            [120.1, 25.2],
            [121.9, 25.1],
            [121.4, 22.7],
            [120.2, 22.0],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Philippines' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [120.0, 14.5],
            [121.0, 18.5],
            [126.2, 8.0],
            [122.0, 6.8],
            [120.0, 14.5],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Sumatra' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [95.3, 5.5],
            [99.8, 3.0],
            [105.9, -5.9],
            [102.0, -4.0],
            [95.3, 5.5],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Java' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [105.4, -6.2],
            [114.4, -7.8],
            [114.0, -8.7],
            [106.0, -7.2],
            [105.4, -6.2],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Borneo' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [109.2, 1.5],
            [117.5, 6.8],
            [118.8, 1.0],
            [115.5, -3.8],
            [110.2, -3.2],
            [109.2, 1.5],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'New Guinea' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [131.0, -1.5],
            [141.0, -2.5],
            [150.6, -10.5],
            [138.0, -8.2],
            [131.0, -1.5],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Australia' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [113.5, -22.0],
            [122.2, -18.0],
            [130.8, -12.4],
            [136.8, -12.2],
            [142.5, -10.7],
            [149.0, -20.5],
            [153.6, -28.0],
            [150.0, -37.5],
            [144.9, -38.4],
            [138.5, -35.2],
            [130.0, -31.8],
            [115.8, -34.3],
            [113.5, -22.0],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'New Zealand' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [166.5, -46.2],
            [172.8, -43.5],
            [178.4, -37.7],
            [173.0, -34.5],
            [174.5, -39.0],
            [168.0, -45.5],
            [166.5, -46.2],
          ],
        ],
      },
    },
  ],
};

export function buildGraticuleGeoJson(): GeoFeatureCollection<GeoLineString> {
  const features: Array<GeoFeature<GeoLineString>> = [];

  for (const lat of [-60, -30, 0, 30, 60]) {
    features.push({
      type: 'Feature',
      properties: { kind: lat === 0 ? 'equator' : 'parallel' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [-180, lat],
          [180, lat],
        ],
      },
    });
  }

  for (const lng of [-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150]) {
    features.push({
      type: 'Feature',
      properties: { kind: lng === 0 ? 'prime' : 'meridian' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [lng, -82],
          [lng, 82],
        ],
      },
    });
  }

  return { type: 'FeatureCollection', features };
}
