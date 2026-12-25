'use strict';
/* Läuft vor dem ersten Bild: Die App sagt in der Adresse, ob dunkel gestartet wird. Die Einstellungen selbst sind erst später gelesen. */
document.documentElement.dataset.thema = /[?&]dunkel=1/.test(location.search) ? 'dunkel' : 'hell';
