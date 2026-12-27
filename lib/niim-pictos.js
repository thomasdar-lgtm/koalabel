'use strict';
/*
 * Banque d'images de KoaLabel pour les petites étiquettes Niimbot (12 mm de haut).
 * Pictos originaux, dessinés pour KoaLabel : traits épais et formes pleines, lisibles en noir et blanc
 * à 203 dpi. Coordonnées sur une grille 24 × 24, dessinées avec Path2D (rendu immédiat, hors ligne).
 * Chaque picto = liste de tracés : [mode, chemin] avec mode 's' (trait), 'f' (plein noir), 'w' (plein blanc).
 */
const circ = (cx, cy, r, ry = r) => `M${cx - r} ${cy}a${r} ${ry} 0 1 0 ${2 * r} 0a${r} ${ry} 0 1 0 ${-2 * r} 0z`;
const NIIM_PICTOS = [
  { id: 'cadeau', nom: 'Cadeau', d: [['s', 'M4 11h16v9H4z M3 7h18v4H3z M12 7v13'], ['s', 'M12 7C10.5 3.5 6.5 3 7 5.5 7.5 7 12 7 12 7z M12 7c1.5-3.5 5.5-4 5-1.5C16.5 7 12 7 12 7z']] },
  { id: 'coeur', nom: 'Cœur', d: [['f', 'M12 20.5S3.5 15 3.5 9A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 20.5 9c0 6-8.5 11.5-8.5 11.5z']] },
  { id: 'etoile', nom: 'Étoile', d: [['f', 'M12 2.5l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 17.2l-5.9 3.3 1.3-6.6-4.9-4.5 6.6-.8z']] },
  { id: 'merci', nom: 'Merci', d: [['s', 'M4 4.5h16v11.5H10l-5 4v-4H4z'], ['f', 'M12 13.2s-3.6-2.2-3.6-4.6a1.8 1.8 0 0 1 3.6-.6 1.8 1.8 0 0 1 3.6.6c0 2.4-3.6 4.6-3.6 4.6z']] },
  { id: 'colis', nom: 'Colis', d: [['s', 'M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10 M7.5 5l9 4']] },
  { id: 'fragile', nom: 'Fragile', d: [['s', 'M7 3h10l-1 7a4 4 0 0 1-8 0z M12 14v6 M8 21h8 M10 3l1.5 3.5L10 8']] },
  { id: 'haut', nom: 'Haut', d: [['s', 'M8 21V5 M4 9l4-4 4 4 M16 21V5 M12 9l4-4 4 4']] },
  { id: 'attention', nom: 'Attention', d: [['s', 'M12 3l10 18H2z M12 10v5'], ['f', circ(12, 18, 1.3)]] },
  { id: 'eclair', nom: 'Éclair', d: [['f', 'M13.5 2L4 14h7l-1.5 8L19 10h-7z']] },
  { id: 'sourire', nom: 'Sourire', d: [['s', circ(12, 12, 9) + ' M8 14.5c1 1.8 2.4 2.7 4 2.7s3-.9 4-2.7'], ['f', circ(9, 9.5, 1.3) + circ(15, 9.5, 1.3)]] },
  { id: 'ok', nom: 'Validé', d: [['s', 'M4 12.5l5 5L20 6']] },
  { id: 'croix', nom: 'Croix', d: [['s', 'M5 5l14 14 M19 5L5 19']] },
  { id: 'soleil', nom: 'Soleil', d: [['f', circ(12, 12, 4)], ['s', 'M12 2v2.5 M12 19.5V22 M2 12h2.5 M19.5 12H22 M4.9 4.9l1.8 1.8 M17.3 17.3l1.8 1.8 M4.9 19.1l1.8-1.8 M17.3 6.7l1.8-1.8']] },
  { id: 'lune', nom: 'Lune', d: [['f', 'M20 14.5A8.5 8.5 0 1 1 9.5 4 6.8 6.8 0 0 0 20 14.5z']] },
  { id: 'flocon', nom: 'Flocon', d: [['s', 'M12 2v20 M3.3 7l17.4 10 M3.3 17L20.7 7 M9 3.8l3 2 3-2 M9 20.2l3-2 3 2 M3.6 10.3l3-1.3-.3-3.4 M20.4 13.7l-3 1.3.3 3.4 M3.6 13.7l3 1.3-.3 3.4 M20.4 10.3l-3-1.3.3-3.4']] },
  { id: 'sapin', nom: 'Sapin', d: [['f', 'M12 2l5 7h-3l4.5 6H15l4 5H5l4-5H5.5L10 9H7z M10.8 20h2.4v2.5h-2.4z']] },
  { id: 'feuille', nom: 'Feuille', d: [['s', 'M5 19C5 10 10 5 20 4c-1 10-6 15-15 15z M5 19l8.5-8.5']] },
  { id: 'couronne', nom: 'Couronne', d: [['f', 'M3 8l4.5 4.2L12 5l4.5 7.2L21 8l-2 11H5z']] },
  { id: 'diamant', nom: 'Diamant', d: [['s', 'M6.5 3h11l4 6L12 21 2.5 9z M2.5 9h19 M9.5 3L12 9l2.5-6 M12 9v12']] },
  { id: 'patte', nom: 'Patte', d: [['f', 'M12 12c-3 0-6 3.6-6 6.2 0 1.9 1.9 2.3 3 2.3s2-.9 3-.9 1.9.9 3 .9 3-.4 3-2.3c0-2.6-3-6.2-6-6.2z' + circ(5.6, 10.5, 2, 2.5) + circ(9.6, 6.3, 2, 2.5) + circ(14.4, 6.3, 2, 2.5) + circ(18.4, 10.5, 2, 2.5)]] },
  { id: 'koala', nom: 'Koala', d: [['f', circ(5.2, 8.5, 4) + circ(18.8, 8.5, 4)], ['w', circ(5.2, 8.5, 1.8) + circ(18.8, 8.5, 1.8) + circ(12, 13, 7, 6.5)], ['s', circ(12, 13, 7, 6.5)], ['f', circ(12, 14.2, 2.1, 2.9) + circ(8.8, 11, 1.1) + circ(15.2, 11, 1.1)]] },
  { id: 'carte', nom: 'Carte', d: [['s', 'M6.5 2.5h11a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2z'], ['f', 'M12 6.5l1.5 3.1 3.4.4-2.5 2.3.7 3.4L12 14l-3.1 1.7.7-3.4-2.5-2.3 3.4-.4z']] },
  { id: 'ciseaux', nom: 'Ciseaux', d: [['s', circ(6, 6, 3) + circ(6, 18, 3) + ' M8.6 7.6L21 19 M8.6 16.4L21 5']] },
  { id: 'maison', nom: 'Maison', d: [['s', 'M3 11l9-8 9 8 M5 9.5V21h14V9.5 M10 21v-6h4v6']] },
  { id: 'enveloppe', nom: 'Enveloppe', d: [['s', 'M3 5h18v14H3z M3 5l9 8 9-8']] },
  { id: 'flamme', nom: 'Flamme', d: [['f', 'M12 2c1 4 6.5 6.2 6.5 12.2a6.5 6.5 0 0 1-13 0c0-3.2 2-5.4 3.2-6.4 0 2.2 1 3.4 2.2 3.4C11 8 9.8 5.4 12 2z']] },
  { id: 'musique', nom: 'Musique', d: [['s', 'M9 17.5V5l11-2v12.5'], ['f', circ(6.2, 17.8, 2.9, 2.4) + circ(17.2, 15.8, 2.9, 2.4)]] },
  { id: 'loupe', nom: 'Loupe', d: [['s', circ(10, 10, 6.5) + ' M15 15l6 6']] },
];
/* ---------- Banque étoffée (1.8.1) : pictos rangés par thème ---------- */
// Tracé optionnel en 3e position : [rotation°, dx, dy, échelle] autour du centre (12, 12). Mode 'e' = trait blanc (gomme).
const HEART = 'M12 20.5S3.5 15 3.5 9A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 20.5 9c0 6-8.5 11.5-8.5 11.5z';
const STAR = 'M12 2.5l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 17.2l-5.9 3.3 1.3-6.6-4.9-4.5 6.6-.8z';
const CLOUD = 'M7 19a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.5 1.2A3.9 3.9 0 0 1 17.5 19z';
const ARROW = 'M3 12h17 M14 6l6 6-6 6';
const EGG = 'M12 2.5c-4 0-7 6-7 11a7 7 0 0 0 14 0c0-5-3-11-7-11z';
const poly = (cx, cy, R, r, n, a0 = -90) => { let d = ''; for (let i = 0; i < 2 * n; i++) { const a = (a0 + i * 180 / n) * Math.PI / 180, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + (cx + q * Math.cos(a)).toFixed(2) + ' ' + (cy + q * Math.sin(a)).toFixed(2); } return d + 'z'; };
const ring = (cx, cy, d, r, n, a0 = -90) => { let s = ''; for (let i = 0; i < n; i++) { const a = (a0 + i * 360 / n) * Math.PI / 180; s += circ(cx + d * Math.cos(a), cy + d * Math.sin(a), r); } return s; };
NIIM_PICTOS.push(
  // Envoi & Vinted
  { id: 'camion', nom: 'Livraison', cat: 'envoi', d: [['s', 'M2 5.5h12v10.5H2z M14 9h4l3.5 3.5V16H14z'], ['w', circ(6, 17.5, 2.2) + circ(17, 17.5, 2.2)], ['s', circ(6, 17.5, 2.2) + circ(17, 17.5, 2.2)]] },
  { id: 'avion-papier', nom: 'Envoi', cat: 'envoi', d: [['s', 'M21.5 2.5L2.5 10l7 3.5 3.5 7z M21.5 2.5l-12 11']] },
  { id: 'colis-ouvert', nom: 'Colis ouvert', cat: 'envoi', d: [['s', 'M4 10h16v10H4z M4 10L2 6h7l3 4 M20 10l2-4h-7l-3 4']] },
  { id: 'scotch', nom: 'Scotch', cat: 'envoi', d: [['s', circ(10, 11, 7) + circ(10, 11, 2.6) + ' M10 18h11v-3']] },
  { id: 'prix', nom: 'Prix', cat: 'envoi', d: [['s', 'M3 12V3.5h8.5L21 13l-8 8z'], ['f', circ(7.5, 8, 1.7)]] },
  { id: 'euro', nom: 'Euro', cat: 'envoi', d: [['s', 'M18 6A7.5 7.5 0 1 0 18 18 M3.5 10h10 M3.5 14h10']] },
  { id: 'sac', nom: 'Sac', cat: 'envoi', d: [['s', 'M5 8h14l-1 13H6z M9 11V6a3 3 0 0 1 6 0v5']] },
  { id: 'panier', nom: 'Panier', cat: 'envoi', d: [['s', 'M2.5 9h19l-2 11h-15z M7 9l4-6 M17 9l-4-6 M8.5 12.5v4.5 M12 12.5v4.5 M15.5 12.5v4.5']] },
  { id: 'balance', nom: 'Poids', cat: 'envoi', d: [['s', 'M12 4v16 M7 20.5h10 M4 7h16 M4 7l-2.5 6 M4 7l2.5 6 M20 7l-2.5 6 M20 7l2.5 6'], ['f', 'M1 13h6a3 3 0 0 1-6 0z M17 13h6a3 3 0 0 1-6 0z'], ['f', circ(12, 3.5, 1.6)]] },
  { id: 'parapluie', nom: 'Craint l\'eau', cat: 'envoi', d: [['f', 'M2.5 12.5a9.5 9.5 0 0 1 19 0z'], ['s', 'M12 12v7a2 2 0 0 1-4 0 M12 3V1.8']] },
  { id: 'monde', nom: 'International', cat: 'envoi', d: [['s', circ(12, 12, 9) + circ(12, 12, 4, 9) + ' M3 12h18']] },
  { id: 'pin', nom: 'Point relais', cat: 'envoi', d: [['f', 'M12 22s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z'], ['w', circ(12, 10, 2.7)]] },
  { id: 'code-barres', nom: 'Code-barres', cat: 'envoi', d: [['f', 'M2.5 5h2.2v14H2.5z M6.3 5h1.2v14H6.3z M9 5h2.6v14H9z M13 5h1.2v14H13z M15.6 5h2.4v14h-2.4z M19.4 5h2.1v14h-2.1z']] },
  { id: 'cadenas', nom: 'Cadenas', cat: 'envoi', d: [['s', 'M8 11V8a4 4 0 0 1 8 0v3'], ['f', 'M4.5 11h15v10.5h-15z'], ['w', circ(12, 15.5, 1.8) + 'M11.2 16h1.6v3h-1.6z']] },
  { id: 'horloge', nom: 'Horloge', cat: 'envoi', d: [['s', circ(12, 12, 9) + ' M12 7v5l3.5 2.5']] },
  { id: 'calendrier', nom: 'Calendrier', cat: 'envoi', d: [['s', 'M3.5 5.5h17v15h-17z M3.5 10h17 M8 3v5 M16 3v5'], ['f', 'M6.5 13h3.2v3.2H6.5z M14.3 13h3.2v3.2h-3.2z']] },
  // Merci & fête
  { id: 'coeur-vide', nom: 'Cœur contour', cat: 'merci', d: [['s', HEART]] },
  { id: 'coeurs', nom: 'Deux cœurs', cat: 'merci', d: [['f', HEART, [-12, -4.5, -3, .62]], ['w', HEART, [12, 3.5, 3, .7]], ['s', HEART, [12, 3.5, 3, .7]]] },
  { id: 'etoiles', nom: 'Étoiles', cat: 'merci', d: [['f', STAR, [0, -3, 2, .62]], ['f', STAR, [0, 6, -6.5, .38]], ['f', STAR, [0, 6.5, 5.5, .32]]] },
  { id: 'etoile-vide', nom: 'Étoile contour', cat: 'merci', d: [['s', STAR]] },
  { id: 'brillant', nom: 'Brillant', cat: 'merci', d: [['f', 'M10 2c.8 5 2 6.2 7 7-5 .8-6.2 2-7 7-.8-5-2-6.2-7-7 5-.8 6.2-2 7-7z M18 13.5c.4 2.6 1 3.2 3.5 3.5-2.5.4-3.1 1-3.5 3.5-.4-2.5-1-3.1-3.5-3.5 2.5-.3 3.1-.9 3.5-3.5z']] },
  { id: 'pouce', nom: 'Super', cat: 'merci', d: [['f', 'M2.5 10h3.5v10.5H2.5z M8 10l3.5-7c1.6 0 2.6 1.1 2.3 2.7L13 9.5h6a1.8 1.8 0 0 1 1.8 2.1l-1.3 7A2 2 0 0 1 17.5 20.5H8z']] },
  { id: 'clin', nom: 'Clin d\'œil', cat: 'merci', d: [['s', circ(12, 12, 9) + ' M8 14.5c1 1.8 2.4 2.7 4 2.7s3-.9 4-2.7 M13.5 9.5h3'], ['f', circ(9, 9.5, 1.3)]] },
  { id: 'ballon', nom: 'Ballon', cat: 'merci', d: [['f', 'M12 15.5c-3.6 0-6-3.4-6-7a6 6 0 0 1 12 0c0 3.6-2.4 7-6 7z M12 15l-1.3 1.8h2.6z'], ['s', 'M12 17c-1.2 1.8 1.2 2.8 0 5']] },
  { id: 'fete', nom: 'Fête', cat: 'merci', d: [['f', 'M12 3.5L5.5 21h13z'], ['e', 'M8.3 14.5h7.4 M10 9.5h4'], ['f', circ(12, 3, 2)], ['s', 'M3 5l1.5 1.5 M21 5l-1.5 1.5 M20 11h2 M2 11h2']] },
  { id: 'gateau', nom: 'Gâteau', cat: 'merci', d: [['s', 'M4 12.5h16v8.5H4z M4 16c2 1.5 4 1.5 5.3 0s4-1.5 5.4 0 4 1.5 5.3 0 M8 12.5V9.5 M12 12.5V9.5 M16 12.5V9.5'], ['f', circ(8, 6, 1.3, 1.9) + circ(12, 6, 1.3, 1.9) + circ(16, 6, 1.3, 1.9)]] },
  { id: 'noeud', nom: 'Nœud', cat: 'merci', d: [['f', 'M12 12L3 6.5v11z M12 12l9-5.5v11z'], ['w', circ(12, 12, 3.2)], ['f', circ(12, 12, 2.2)]] },
  { id: 'fleur', nom: 'Fleur', cat: 'merci', d: [['f', ring(12, 12, 5, 3.6, 5)], ['w', circ(12, 12, 2.8)], ['f', circ(12, 12, 1.4)]] },
  { id: 'papillon', nom: 'Papillon', cat: 'merci', d: [['f', 'M12 12C9 4 2.5 3 2.5 7.5S6 12 12 12z M12 12c3-8 9.5-9 9.5-4.5S18 12 12 12z M12 12c-5 0-8.5 2-7.5 5.5s4.5 1.5 7.5-5.5z M12 12c5 0 8.5 2 7.5 5.5S16.5 19 12 12z'], ['e', 'M12 6v13'], ['f', circ(12, 12, 1.1, 6)], ['s', 'M11 5.5l-1.5-3 M13 5.5l1.5-3']] },
  { id: 'trefle', nom: 'Chance', cat: 'merci', d: [['f', ring(12, 11, 4.4, 3.7, 4, -45)], ['s', 'M12 12c1 4 3 7 5 9.5']] },
  { id: 'cible-coeur', nom: 'Bisou', cat: 'merci', d: [['s', 'M3.5 12c2-2.5 4-3.5 5.5-2.2C10 9 11 8.6 12 9.6c1-1 2-.6 3 .2C16.5 8.5 18.5 9.5 20.5 12c-2 3-5 4.5-8.5 4.5S5.5 15 3.5 12z M3.5 12c3 1 13.5 1 17 0']] },
  // Nature & saisons
  { id: 'nuage', nom: 'Nuage', cat: 'saisons', d: [['f', CLOUD]] },
  { id: 'pluie', nom: 'Pluie', cat: 'saisons', d: [['f', CLOUD, [0, 0, -3.5, .85]], ['s', 'M8 18.5l-1 3 M12 18.5l-1 3 M16 18.5l-1 3']] },
  { id: 'orage', nom: 'Orage', cat: 'saisons', d: [['f', CLOUD, [0, 0, -4, .85]], ['f', 'M12.5 13.5L9 18.5h3l-1 4.5 4.5-6h-3l1.5-3.5z']] },
  { id: 'arc-en-ciel', nom: 'Arc-en-ciel', cat: 'saisons', d: [['s', 'M2.5 18.5a9.5 9.5 0 0 1 19 0 M6 18.5a6 6 0 0 1 12 0 M9.5 18.5a2.5 2.5 0 0 1 5 0']] },
  { id: 'arbre', nom: 'Arbre', cat: 'saisons', d: [['f', circ(12, 9, 7.5, 6.8)], ['s', 'M12 14v8 M9 22h6']] },
  { id: 'montagne', nom: 'Montagne', cat: 'saisons', d: [['f', 'M1.5 20L9 6.5l4.5 8 2.5-4 6.5 9.5z'], ['e', 'M6.8 10.5L9 12.2l2-1.7']] },
  { id: 'vague', nom: 'Mer', cat: 'saisons', d: [['s', 'M2 9c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5-.5 M2 15c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5-.5']] },
  { id: 'goutte', nom: 'Goutte', cat: 'saisons', d: [['f', 'M12 2.5S5 10.5 5 15a7 7 0 0 0 14 0c0-4.5-7-12.5-7-12.5z'], ['e', 'M8.5 15a3.5 3.5 0 0 0 2.5 3.4']] },
  { id: 'citrouille', nom: 'Citrouille', cat: 'saisons', d: [['f', circ(12, 14, 9.5, 7.5)], ['e', 'M12 8v12 M7.5 8.5c-1.8 3-1.8 8 0 11 M16.5 8.5c1.8 3 1.8 8 0 11'], ['s', 'M12 6.5c0-2 1-3.5 3-4']] },
  { id: 'fantome', nom: 'Fantôme', cat: 'saisons', d: [['f', 'M5 21.5V11a7 7 0 0 1 14 0v10.5l-2.3-2-2.4 2-2.3-2-2.3 2-2.4-2z'], ['w', circ(9.5, 11, 1.5, 2) + circ(14.5, 11, 1.5, 2)]] },
  { id: 'oeuf-paques', nom: 'Pâques', cat: 'saisons', d: [['f', EGG], ['e', 'M5.6 12.5l2.1 1.6 2.1-1.6 2.2 1.6 2.1-1.6 2.2 1.6 2.1-1.6']] },
  { id: 'bonhomme', nom: 'Bonhomme de neige', cat: 'saisons', d: [['s', circ(12, 6.5, 3.5) + circ(12, 16, 5.5) + ' M7 12l-4-2 M17 12l4-2'], ['f', circ(12, 14.5, .9) + circ(12, 17.5, .9)]] },
  { id: 'boule-noel', nom: 'Boule de Noël', cat: 'saisons', d: [['f', circ(12, 14, 7.5)], ['e', 'M4.8 12.5c4.5 2.2 9.9 2.2 14.4 0'], ['s', 'M10 6.5h4V4.5h-4z M12 4.5V2']] },
  { id: 'cloche', nom: 'Cloche', cat: 'saisons', d: [['f', 'M6 16.5V11a6 6 0 0 1 12 0v5.5l2.5 2.5h-17z' + circ(12, 20.5, 2)], ['s', 'M12 3v2']] },
  { id: 'etoile-filante', nom: 'Étoile filante', cat: 'saisons', d: [['f', STAR, [0, 4.5, -4.5, .55]], ['s', 'M2.5 21.5l8-8 M2.5 15.5l5-5 M8.5 21.5l5-5']] },
  { id: 'feu', nom: 'Feu de camp', cat: 'saisons', d: [['f', 'M12 2.5c1 3.5 5 5 5 9.5a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 0 1.7.8 2.6 1.7 2.6C11.2 7.5 10.5 5 12 2.5z'], ['s', 'M4 21l16-4 M4 17l16 4']] },
  { id: 'cactus', nom: 'Cactus', cat: 'saisons', d: [['s', 'M12 21V4.5 M12 14H8a2 2 0 0 1-2-2V8 M12 11.5h4a2 2 0 0 0 2-2V6 M7 21h10']] },
  // Cuisine
  { id: 'tasse', nom: 'Café', cat: 'cuisine', d: [['f', 'M3.5 9.5h13v5.5a5 5 0 0 1-5 5h-3a5 5 0 0 1-5-5z'], ['s', 'M16.5 11h1a2.7 2.7 0 0 1 0 5.4h-1 M8 2.5c-1 1.5 1 2 0 4 M12 2.5c-1 1.5 1 2 0 4']] },
  { id: 'the', nom: 'Thé', cat: 'cuisine', d: [['s', 'M4 9.5h12v5.5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M16 11h1.5a2.6 2.6 0 0 1 0 5.2H16 M10 9.5V4 M10 4h3v3'], ['f', 'M8.5 12h3v3h-3z']] },
  { id: 'couverts', nom: 'Repas', cat: 'cuisine', d: [['s', 'M5.5 3v6a2.5 2.5 0 0 0 5 0V3 M8 3v18 M18 21V3c-3 1.5-4 4-4 8h4']] },
  { id: 'pomme', nom: 'Fruit', cat: 'cuisine', d: [['f', 'M12 8c-2-1.5-7.5-1.5-7.5 5 0 4.5 3 9 5.2 9 1 0 1.5-.5 2.3-.5s1.3.5 2.3.5c2.2 0 5.2-4.5 5.2-9 0-6.5-5.5-6.5-7.5-5z M13 6.5c.5-2.5 3-3.8 5.3-3.3-.5 2.5-3 3.8-5.3 3.3z'], ['s', 'M11.5 8c0-2-.3-3.5-1.5-5']] },
  { id: 'carotte', nom: 'Légume', cat: 'cuisine', d: [['f', 'M17 7c-1.6-1.6-4.2-1.6-5.8 0L3 21l14-8.2c1.6-1.6 1.6-4.2 0-5.8z'], ['s', 'M16.5 7.5l4.5-4.5 M17 8l5-.5 M16 7l.5-5']] },
  { id: 'poisson', nom: 'Poisson', cat: 'cuisine', d: [['f', 'M2 12c3.5-5.5 10-6.5 14.5 0-4.5 6.5-11 5.5-14.5 0z M15.5 12l6-5v10z'], ['w', circ(6.8, 11, 1.3)]] },
  { id: 'oeuf', nom: 'Œuf', cat: 'cuisine', d: [['s', EGG]] },
  { id: 'fromage', nom: 'Fromage', cat: 'cuisine', d: [['f', 'M2.5 11L16 4.5l5.5 6.5v9h-19z'], ['w', circ(7.5, 15.5, 1.8) + circ(14.5, 14, 1.5) + circ(18.5, 17.5, 1)]] },
  { id: 'pain', nom: 'Pain', cat: 'cuisine', d: [['s', 'M4.5 19.5c-2-2 0-6 4-10s8-6 10-4 0 6-4 10-8 6-10 4z M9 10l2.5 2.5 M12.5 7l2.5 2.5 M6 13.5l2.5 2.5']] },
  { id: 'bouteille', nom: 'Bouteille', cat: 'cuisine', d: [['s', 'M10 2.5h4 M10.5 2.5v4L8 10v11.5h8V10l-2.5-3.5v-4'], ['f', 'M8 13h8v5H8z']] },
  { id: 'vin', nom: 'Vin', cat: 'cuisine', d: [['s', 'M6.5 2.5h11c0 5.5-2.2 9-5.5 9S6.5 8 6.5 2.5z M12 11.5V20.5 M7.5 21h9'], ['f', 'M7 6.5h10c-.6 3.2-2.4 4.6-5 4.6S7.6 9.7 7 6.5z']] },
  { id: 'ble', nom: 'Farine', cat: 'cuisine', d: [['s', 'M12 22V8'], ['f', circ(12, 5, 1.7, 2.7) + circ(9.3, 9.5, 1.7, 2.6) + circ(14.7, 9.5, 1.7, 2.6) + circ(9.3, 14.5, 1.7, 2.6) + circ(14.7, 14.5, 1.7, 2.6)]] },
  { id: 'epices', nom: 'Épices', cat: 'cuisine', d: [['s', 'M7 11h10v9.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 20.5z'], ['f', 'M8 4h8l1 7H7z M7 14.5h10v3.5H7z'], ['w', circ(10.3, 7.3, 1) + circ(13.7, 7.3, 1)]] },
  { id: 'piment', nom: 'Piment', cat: 'cuisine', d: [['f', 'M18.5 7.5c-1 7-6 13-15 13.5 4.5-3.5 6.5-9 8.5-12.5 2-2.8 5.5-2.5 6.5-1z'], ['s', 'M17 7.5c0-2 1-3.5 3-4.5']] },
  { id: 'bocal', nom: 'Bocal', cat: 'cuisine', d: [['s', 'M6 3h12v3.5H6z M7 6.5c-1.5 1-2 2-2 3.5v10a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 20V10c0-1.5-.5-2.5-2-3.5'], ['f', 'M5 12h14v5.5H5z']] },
  { id: 'lait', nom: 'Lait', cat: 'cuisine', d: [['s', 'M7 8.5L9 4h6l2 4.5V21.5H7z M7 8.5h10 M9 4V2.5h6V4'], ['f', 'M7 12.5h10v5H7z']] },
  { id: 'glace', nom: 'Glace', cat: 'cuisine', d: [['f', circ(12, 7.5, 5.5)], ['s', 'M7 12l5 10 5-10z']] },
  { id: 'biscuit', nom: 'Biscuit', cat: 'cuisine', d: [['s', circ(12, 12, 9)], ['f', circ(8.5, 9, 1.5) + circ(14, 7.5, 1.3) + circ(15.8, 13, 1.6) + circ(9.5, 15.5, 1.4) + circ(12.8, 17.6, 1)]] },
  { id: 'pizza', nom: 'Pizza', cat: 'cuisine', d: [['s', 'M12 21.5L2.5 6c6-3.8 13-3.8 19 0z M4.5 9c4.6-2.6 10.4-2.6 15 0'], ['f', circ(12, 11.5, 1.6) + circ(9.2, 14.2, 1.3) + circ(14.2, 15, 1.2)]] },
  { id: 'casserole', nom: 'Cuisiner', cat: 'cuisine', d: [['f', 'M3 10h14v6.5a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z'], ['s', 'M17 11.5h4.5 M2 10h16 M7 6.5c-.8-1 .8-1.8 0-3 M11.5 6.5c-.8-1 .8-1.8 0-3']] },
  // Maison & rangement
  { id: 'cle', nom: 'Clé', cat: 'maison', d: [['s', circ(7, 12, 4) + ' M11 12h10.5 M18.5 12v4 M15 12v3']] },
  { id: 'ampoule', nom: 'Ampoule', cat: 'maison', d: [['s', 'M9 17.5c0-3-3.5-4.5-3.5-8.5a6.5 6.5 0 0 1 13 0c0 4-3.5 5.5-3.5 8.5z M9.5 21h5']] },
  { id: 'batterie', nom: 'Batterie', cat: 'maison', d: [['s', 'M2.5 7h16v10h-16z M21 10.5v3'], ['f', 'M5 9.5h4v5H5z M10.5 9.5h4v5h-4z']] },
  { id: 'prise', nom: 'Électrique', cat: 'maison', d: [['s', 'M8.5 2.5v5 M15.5 2.5v5 M5 7.5h14v3a7 7 0 0 1-14 0z M12 17.5V22']] },
  { id: 'cable', nom: 'Câble', cat: 'maison', d: [['f', 'M8 2.5h8v6H8z'], ['s', 'M10 2.5V0.8 M14 2.5V0.8 M12 8.5v4a4 4 0 0 1-8 0V11 M4 11v11']] },
  { id: 'telephone', nom: 'Téléphone', cat: 'maison', d: [['s', 'M7 2.5h10a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 20V4A1.5 1.5 0 0 1 7 2.5z M10.5 18.5h3']] },
  { id: 'ordi', nom: 'Ordinateur', cat: 'maison', d: [['s', 'M4 5h16v11H4z M1.5 20h21 M4 16l-2.5 4 M20 16l2.5 4']] },
  { id: 'photo', nom: 'Photo', cat: 'maison', d: [['s', 'M2.5 8h4.5l2-3h6l2 3h4.5v12h-19z' + circ(12, 13.5, 3.8)]] },
  { id: 'casque', nom: 'Casque', cat: 'maison', d: [['s', 'M4.5 15v-3a7.5 7.5 0 0 1 15 0v3'], ['f', 'M2.5 13.5h5v8h-5z M16.5 13.5h5v8h-5z']] },
  { id: 'crayon', nom: 'Crayon', cat: 'maison', d: [['s', 'M4 20l1-5L16 4l4 4L9 19z M14 6l4 4'], ['f', 'M3.5 20.5l1.3-5 3.7 3.7z']] },
  { id: 'livre', nom: 'Livre', cat: 'maison', d: [['s', 'M3 4.5h6.5a2.5 2.5 0 0 1 2.5 2.5V20a2 2 0 0 0-2-2H3z M21 4.5h-6.5A2.5 2.5 0 0 0 12 7v13a2 2 0 0 1 2-2h7z']] },
  { id: 'dossier', nom: 'Dossier', cat: 'maison', d: [['f', 'M2 4.5h7.5l2.2 2.5H22v13.5H2z'], ['e', 'M2 9.5h20']] },
  { id: 'marteau', nom: 'Outils', cat: 'maison', d: [['f', 'M8 3h9l3.5 3.5H17v3.5H8z'], ['s', 'M12.5 10v11.5']] },
  { id: 'tournevis', nom: 'Tournevis', cat: 'maison', d: [['s', 'M12 1.8V10'], ['f', 'M8.5 10h7v4.5l-1 7.5h-5l-1-7.5z'], ['e', 'M12 15v4.5']] },
  { id: 'pilule', nom: 'Médicament', cat: 'maison', d: [['s', 'M8.5 7.5h7a4.5 4.5 0 0 1 0 9h-7a4.5 4.5 0 0 1 0-9z', [-45]], ['f', 'M12 7.5H8.5a4.5 4.5 0 0 0 0 9H12z', [-45]]] },
  { id: 'pharmacie', nom: 'Soin', cat: 'maison', d: [['f', 'M8.8 2.5h6.4v6.3h6.3v6.4h-6.3v6.3H8.8v-6.3H2.5V8.8h6.3z']] },
  { id: 'tshirt', nom: 'Vêtement', cat: 'maison', d: [['s', 'M8 3L2.5 6.5 5 11l2.5-1.2V21h9V9.8L19 11l2.5-4.5L16 3c-.6 1.6-2 2.6-4 2.6S8.6 4.6 8 3z']] },
  { id: 'chaussette', nom: 'Chaussette', cat: 'maison', d: [['s', 'M8.5 2.5h7v10.5l-4.2 6.3a3.2 3.2 0 0 1-5.4-3.4l2.6-3.4z'], ['f', 'M8.5 2.5h7v3.5h-7z']] },
  { id: 'linge', nom: 'Linge', cat: 'maison', d: [['s', 'M4 2.5h16v19H4z M4 6.5h16' + circ(12, 14, 4.5)], ['f', circ(7, 4.5, .9) + circ(10, 4.5, .9)]] },
  { id: 'chat', nom: 'Chat', cat: 'maison', d: [['f', 'M4.5 13c0-2.5.5-4.5 1.5-6L5 2.5l4.5 2.8a8 8 0 0 1 5 0L19 2.5 18 7c1 1.5 1.5 3.5 1.5 6 0 5-3.5 8.5-7.5 8.5S4.5 18 4.5 13z'], ['w', circ(9, 12.5, 1.3, 1.8) + circ(15, 12.5, 1.3, 1.8) + 'M10.8 16h2.4L12 17.4z']] },
  { id: 'os', nom: 'Chien', cat: 'maison', d: [['f', 'M5.5 10h13v4h-13z', [-35, 0, 0, .9]], ['f', circ(5, 9, 2.8), [-35, 0, 0, .9]], ['f', circ(5, 15, 2.8), [-35, 0, 0, .9]], ['f', circ(19, 9, 2.8), [-35, 0, 0, .9]], ['f', circ(19, 15, 2.8), [-35, 0, 0, .9]]] },
  { id: 'fourmi', nom: 'Fourmi', cat: 'maison', d: [['f', circ(12, 5.3, 2.4) + circ(12, 11, 1.9, 2.5) + circ(12, 18.2, 2.8, 3.6)], ['s', 'M10.3 10.2L6 7.5 M13.7 10.2L18 7.5 M10 11.5H5 M14 11.5h5 M10.3 12.8L6.5 16 M13.7 12.8l3.8 3.2 M10.8 3.4L9 1.6 M13.2 3.4L15 1.6']] },
  { id: 'plante', nom: 'Plante', cat: 'maison', d: [['f', 'M6.5 14h11L16 22H8z'], ['s', 'M12 14V7 M12 11c-1-3-4-4.5-6.5-4 .5 2.5 3 4.5 6.5 4z M12 8.5c.8-3 3.5-4.5 6.5-4-.5 3-3 4.5-6.5 4z']] },
  { id: 'voiture', nom: 'Voiture', cat: 'maison', d: [['s', 'M2.5 16v-4l3-5.5h13l3 5.5v4z M2.5 12h19'], ['f', circ(7, 17.5, 2.5) + circ(17, 17.5, 2.5)]] },
  { id: 'velo', nom: 'Vélo', cat: 'maison', d: [['s', circ(5.5, 16, 4) + circ(18.5, 16, 4) + ' M5.5 16l4-7.5h6.5l2.5 7.5 M9.5 8.5l3.5 7.5H5.5 M8 5.5h3.5 M16 8.5l-1-3h2.5']] },
  { id: 'ancre', nom: 'Ancre', cat: 'maison', d: [['s', circ(12, 4.5, 2.2) + ' M12 6.7V21 M8 10.5h8 M4 14c0 4 3.5 7 8 7s8-3 8-7']] },
  { id: 'poubelle', nom: 'Poubelle', cat: 'maison', d: [['s', 'M3.5 6.5h17 M9.5 6.5V3.5h5v3 M5.5 6.5l1 15h11l1-15 M10 10.5v7 M14 10.5v7']] },
  { id: 'lit', nom: 'Chambre', cat: 'maison', d: [['s', 'M2.5 19.5v-14 M2.5 15h19v4.5 M10.5 11h8a3 3 0 0 1 3 3v1'], ['f', circ(6.5, 11.5, 2.3, 2)]] },
  { id: 'biberon', nom: 'Bébé', cat: 'maison', d: [['s', 'M7.5 9h9v11a1.5 1.5 0 0 1-1.5 1.5H9A1.5 1.5 0 0 1 7.5 20z M6.5 9h11 M9.5 9V7l1-3.5h3l1 3.5v2 M7.5 13h3 M7.5 16.5h3']] },
  { id: 'carton', nom: 'Déménagement', cat: 'maison', d: [['s', 'M3 6h18v15H3z M3 6l2-3h14l2 3'], ['f', 'M9.5 3h5v6.5h-5z'], ['s', 'M7 15h10 M7 18h6']] },
  // Loisirs
  { id: 'manette', nom: 'Jeu vidéo', cat: 'loisirs', d: [['f', 'M7 6.5h10c3 0 5 3 5 7.5 0 3.5-1 5.5-3 5.5-2.5 0-3-3-5-3h-4c-2 0-2.5 3-5 3-2 0-3-2-3-5.5C2 9.5 4 6.5 7 6.5z'], ['e', 'M7.5 10.2v4.6 M5.2 12.5h4.6'], ['w', circ(15.5, 11.3, 1.2) + circ(18, 13.7, 1.2)]] },
  { id: 'de', nom: 'Dé', cat: 'loisirs', d: [['s', 'M5 3.5h14a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5z'], ['f', circ(8, 8, 1.7) + circ(16, 8, 1.7) + circ(12, 12, 1.7) + circ(8, 16, 1.7) + circ(16, 16, 1.7)]] },
  { id: 'trophee', nom: 'Trophée', cat: 'loisirs', d: [['f', 'M6.5 3h11v6.5a5.5 5.5 0 0 1-11 0z M8 20h8v2H8z'], ['s', 'M6.5 5.5h-3c0 3 1.5 5 3.5 5.5 M17.5 5.5h3c0 3-1.5 5-3.5 5.5 M12 15v5']] },
  { id: 'medaille', nom: 'Médaille', cat: 'loisirs', d: [['s', 'M7.5 2l3.5 7.5 M16.5 2L13 9.5'], ['f', circ(12, 15.5, 6.5)], ['w', STAR, [0, 0, 3.5, .38]]] },
  { id: 'puzzle', nom: 'Puzzle', cat: 'loisirs', d: [['f', 'M3 7.5h4.5a2.5 2.5 0 1 1 5 0H17v4.5a2.5 2.5 0 1 1 0 5v4.5H3v-4.5a2.5 2.5 0 1 0 0-5z']] },
  { id: 'foot', nom: 'Football', cat: 'loisirs', d: [['s', circ(12, 12, 9.2) + ' M12 2.8v5.7 M15.3 10.9l5.2-2 M14 14.8l3.2 4.4 M10 14.8l-3.2 4.4 M8.7 10.9l-5.2-2'], ['f', 'M12 8.5l3.3 2.4-1.3 3.9h-4l-1.3-3.9z']] },
  { id: 'rugby', nom: 'Rugby', cat: 'loisirs', d: [['s', circ(12, 12, 10, 5.8), [-35]], ['s', 'M8 12h8 M12 10v4', [-35]]] },
  { id: 'palette', nom: 'Peinture', cat: 'loisirs', d: [['s', 'M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2.5-1.5H18a3 3 0 0 0 3-3c0-5-4-9-9-9z'], ['f', circ(7.5, 11.5, 1.5) + circ(9.5, 7, 1.5) + circ(14.5, 7, 1.5)]] },
  { id: 'booster', nom: 'Booster', cat: 'loisirs', d: [['s', 'M6 2.5h12l-1 2 1 2v11l-1 2 1 2H6l1-2-1-2v-11l1-2z'], ['f', STAR, [0, 0, 0, .45]]] },
  { id: 'pique', nom: 'Pique', cat: 'loisirs', d: [['f', 'M12 2.5c-2 4-8 6-8 10.5a4 4 0 0 0 7 2.6L10 21h4l-1-5.4a4 4 0 0 0 7-2.6C20 8.5 14 6.5 12 2.5z']] },
  { id: 'trefle-carte', nom: 'Trèfle', cat: 'loisirs', d: [['f', circ(12, 7, 3.8) + circ(7.2, 13.3, 3.8) + circ(16.8, 13.3, 3.8) + 'M12 11l-2 10h4z']] },
  { id: 'carreau', nom: 'Carreau', cat: 'loisirs', d: [['f', 'M12 2L19.5 12 12 22 4.5 12z']] },
  { id: 'valise', nom: 'Voyage', cat: 'loisirs', d: [['s', 'M3.5 7h17v13.5h-17z M9 7V4h6v3 M8 7v13.5 M16 7v13.5']] },
  { id: 'avion', nom: 'Avion', cat: 'loisirs', d: [['f', 'M10.5 2.5c0-.8.7-1.5 1.5-1.5s1.5.7 1.5 1.5V9l8.5 5v2.5L13.5 14v5l2.5 2v1.5L12 21.5l-4 1V21l2.5-2v-5L2 16.5V14l8.5-5z']] },
  { id: 'tente', nom: 'Camping', cat: 'loisirs', d: [['s', 'M2 20.5L12 4l10 16.5z M10 1.5l2 2.5 2-2.5'], ['f', 'M8.5 20.5L12 13.5l3.5 7z']] },
  { id: 'poisson-aqua', nom: 'Aquarium', cat: 'loisirs', d: [['s', 'M2.5 5v15.5h19V5'], ['f', 'M5 13.5c2.2-3.5 6.5-4 10 0-3.5 4-7.8 3.5-10 0z M14.5 13.5l4-3v6z' + circ(18, 6.5, 1.3) + circ(15.5, 3.5, .9)], ['w', circ(8, 13, .9)]] },
  { id: 'livre-ouvert', nom: 'Lecture', cat: 'loisirs', d: [['f', 'M2 5c3-1 7-1 9.2 1.5V20C9 17.8 5 17.8 2 19z M22 5c-3-1-7-1-9.2 1.5V20c2.2-2.2 6.2-2.2 9.2-1z']] },
  { id: 'cinema', nom: 'Film', cat: 'loisirs', d: [['f', 'M2.5 9h19v12h-19z M2.5 7.5L20 3l.8 3L3.3 10.5z'], ['e', 'M6.5 6l2 3 M11.5 4.8l2 3 M16.5 3.6l2 3']] },
  // Flèches & symboles
  { id: 'droite', nom: 'Droite', cat: 'symboles', d: [['s', ARROW]] },
  { id: 'gauche', nom: 'Gauche', cat: 'symboles', d: [['s', ARROW, [180]]] },
  { id: 'fleche-haut', nom: 'Vers le haut', cat: 'symboles', d: [['s', ARROW, [-90]]] },
  { id: 'bas', nom: 'Vers le bas', cat: 'symboles', d: [['s', ARROW, [90]]] },
  { id: 'echange', nom: 'Échange', cat: 'symboles', d: [['s', 'M3.5 7.5h16 M15.5 3.5l4 4-4 4 M20.5 16.5h-16 M8.5 12.5l-4 4 4 4']] },
  { id: 'boucle', nom: 'Réutiliser', cat: 'symboles', d: [['s', 'M20 12a8 8 0 1 1-2.4-5.7 M20 3.5v4.5h-4.5']] },
  { id: 'plus', nom: 'Plus', cat: 'symboles', d: [['s', 'M12 4v16 M4 12h16']] },
  { id: 'moins', nom: 'Moins', cat: 'symboles', d: [['s', 'M4 12h16']] },
  { id: 'exclamation', nom: 'Important', cat: 'symboles', d: [['f', 'M9.8 2.5h4.4l-.9 13h-2.6z' + circ(12, 19.5, 2)]] },
  { id: 'question', nom: 'Question', cat: 'symboles', d: [['s', 'M7.5 8.5a4.5 4.5 0 1 1 6.7 3.9c-1.4.8-2.2 1.6-2.2 3.3v.8'], ['f', circ(12, 20, 1.7)]] },
  { id: 'info', nom: 'Info', cat: 'symboles', d: [['s', circ(12, 12, 9) + ' M12 11v6.5'], ['f', circ(12, 7.5, 1.5)]] },
  { id: 'interdit', nom: 'Interdit', cat: 'symboles', d: [['s', circ(12, 12, 9) + ' M5.6 5.6l12.8 12.8']] },
  { id: 'case-cochee', nom: 'Case cochée', cat: 'symboles', d: [['s', 'M3.5 3.5h17v17h-17z M7.5 12l3 3 6-6.5']] },
  { id: 'case', nom: 'Case vide', cat: 'symboles', d: [['s', 'M3.5 3.5h17v17h-17z']] },
  { id: 'rond', nom: 'Rond', cat: 'symboles', d: [['f', circ(12, 12, 8.5)]] },
  { id: 'carre', nom: 'Carré', cat: 'symboles', d: [['f', 'M4 4h16v16H4z']] },
  { id: 'triangle', nom: 'Triangle', cat: 'symboles', d: [['f', 'M12 3l9.5 17h-19z']] },
  { id: 'badge', nom: 'Nouveau', cat: 'symboles', d: [['f', poly(12, 12, 10.5, 8, 12)]] },
  { id: 'wifi', nom: 'Wi-Fi', cat: 'symboles', d: [['s', 'M2.5 9a14 14 0 0 1 19 0 M5.8 12.5a9.3 9.3 0 0 1 12.4 0 M9 16a4.5 4.5 0 0 1 6 0'], ['f', circ(12, 19.5, 1.7)]] },
  { id: 'drapeau', nom: 'Drapeau', cat: 'symboles', d: [['s', 'M5 21.5V3'], ['f', 'M5 3.5h14l-3 4.8 3 4.7H5z']] },
  { id: 'diese', nom: 'Numéro', cat: 'symboles', d: [['s', 'M9.5 3l-2 18 M16.5 3l-2 18 M4 8.5h17 M3 15.5h17']] },
  { id: 'bulle', nom: 'Bulle', cat: 'symboles', d: [['s', 'M4 4.5h16v11.5H10l-5 4v-4H4z']] },
  { id: 'sablier', nom: 'Sablier', cat: 'symboles', d: [['s', 'M5.5 2.5h13 M5.5 21.5h13 M7 2.5c0 5 5 6 5 9.5s-5 4.5-5 9.5 M17 2.5c0 5-5 6-5 9.5s5 4.5 5 9.5'], ['f', 'M8.5 20c.3-2 3.5-3 3.5-5 0 2 3.2 3 3.5 5z']] },
  { id: 'oeil', nom: 'Œil', cat: 'symboles', d: [['s', 'M2 12c3-5 6.5-7 10-7s7 2 10 7c-3 5-6.5 7-10 7s-7-2-10-7z'], ['f', circ(12, 12, 3.4)]] },
  { id: 'cible', nom: 'Cible', cat: 'symboles', d: [['s', circ(12, 12, 9) + circ(12, 12, 5)], ['f', circ(12, 12, 1.9)]] },
);
// Thèmes de la banque (les pictos d'origine y sont rangés aussi)
const NIIM_CATS = [['envoi', 'Envoi'], ['merci', 'Merci & fête'], ['saisons', 'Nature'], ['cuisine', 'Cuisine'], ['maison', 'Maison'], ['loisirs', 'Loisirs'], ['symboles', 'Symboles']];
{
  const old = { cadeau: 'merci', coeur: 'merci', etoile: 'merci', merci: 'merci', colis: 'envoi', fragile: 'envoi', haut: 'envoi', attention: 'envoi', eclair: 'symboles', sourire: 'merci', ok: 'symboles', croix: 'symboles', soleil: 'saisons', lune: 'saisons', flocon: 'saisons', sapin: 'saisons', feuille: 'saisons', couronne: 'merci', diamant: 'loisirs', patte: 'maison', koala: 'merci', carte: 'loisirs', ciseaux: 'maison', maison: 'maison', enveloppe: 'envoi', flamme: 'saisons', musique: 'loisirs', loupe: 'symboles' };
  for (const p of NIIM_PICTOS) if (!p.cat) p.cat = old[p.id] || 'symboles';
}
// Dessine un picto (noir sur fond déjà blanc) dans le carré (x, y, taille) d'un contexte 2D
function niimDrawPicto(ctx, id, x, y, size) {
  const p = NIIM_PICTOS.find(o => o.id === id);
  if (!p) return;
  const k = size / 24;
  ctx.save();
  ctx.translate(x, y); ctx.scale(k, k);
  ctx.lineWidth = 2.3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [mode, d, t] of p.d) {
    const path = new Path2D(d);
    ctx.save();
    if (t) {   // [rotation°, dx, dy, échelle] autour du centre de la grille
      const [rot = 0, dx = 0, dy = 0, sc = 1] = t;
      ctx.translate(12 + dx, 12 + dy); ctx.rotate(rot * Math.PI / 180); ctx.scale(sc, sc); ctx.translate(-12, -12);
      ctx.lineWidth = 2.3 / sc;
    }
    if (mode === 's' || mode === 'e') { ctx.strokeStyle = mode === 'e' ? '#fff' : '#000'; ctx.stroke(path); }
    else { ctx.fillStyle = mode === 'w' ? '#fff' : '#000'; ctx.fill(path); }
    ctx.restore();
  }
  ctx.restore();
}
