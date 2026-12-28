// Vorschaubilder der Videos aus eigener Auslieferung (scripts/gen-video-posters.mjs). Fehlt eines,
// zeigt die Seite eine schwarze Fläche statt eines Bildes von YouTube.
import type { ImageMetadata } from 'astro';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/video-poster/*.webp', { eager: true });

export function videoPoster(id: string): ImageMetadata | undefined {
  return files[`../assets/video-poster/${id}.webp`]?.default;
}
