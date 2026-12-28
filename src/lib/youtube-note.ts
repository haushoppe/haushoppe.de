import { LANG } from './lang';

// Der Klick auf ein Video ist die Einwilligung, deshalb nennt der Hinweis den Empfänger der Daten vorher.
export const youtubeNote =
  LANG === 'en'
    ? 'External content from YouTube (Google). Loads only after you click.'
    : 'Externe Inhalte von YouTube (Google). Werden erst nach Klick geladen.';
