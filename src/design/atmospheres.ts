export const atmospheres = {
  'after-hours': 'After Hours',
  'midnight-honey': 'Midnight Honey',
  'damson-haze': 'Damson Haze',
} as const;

export type Atmosphere = keyof typeof atmospheres;
export const defaultAtmosphere: Atmosphere = 'after-hours';
export const atmosphereKey = 'musique.atmosphere';

export function parseAtmosphere(value: unknown): Atmosphere | null {
  return typeof value === 'string' && Object.hasOwn(atmospheres, value)
    ? value as Atmosphere
    : null;
}
