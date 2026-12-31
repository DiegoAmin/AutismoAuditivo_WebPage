export const primaryNavigation = [
  { to: '/dashboard', label: 'Inicio', icon: 'home' },
  { to: '/explore', label: 'Explorar', icon: 'search' },
  { to: '/community', label: 'Comunidad', icon: 'community', legacy: ['/roulette', '/lists', '/reviews', '/muro'] },
  { to: '/library', label: 'Biblioteca', icon: 'library' },
  { to: '/profile', label: 'Perfil', icon: 'profile', legacy: ['/user'] },
] as const;

export const communityNavigation = [
  { to: '/dashboard', label: 'Artista de la semana', description: 'Consulta la selección y el progreso del grupo.' },
  { to: '/community/sessions', label: 'Sesiones semanales', description: 'Revisa las selecciones y reseñas de semanas anteriores.' },
  { to: '/roulette', label: 'Ruleta', description: 'Consulta las categorías y la próxima selección.' },
  { to: '/lists', label: 'Archivo de artistas', description: 'Listas oficiales, sugerencias e historial.' },
  { to: '/reviews', label: 'Foro', description: 'Reseñas, favoritos y conversaciones.' },
  { to: '/muro', label: 'Bangers', description: 'Recomendaciones de canciones y álbumes.' },
] as const;

export type PrimaryItem = typeof primaryNavigation[number];

export function isCurrentSection(item: PrimaryItem, pathname: string): boolean {
  const paths = 'legacy' in item ? [item.to, ...item.legacy] : [item.to];
  return paths.some(path => pathname === path || pathname.startsWith(path + '/'));
}
