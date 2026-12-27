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
// Dessine un picto (noir sur fond déjà blanc) dans le carré (x, y, taille) d'un contexte 2D
function niimDrawPicto(ctx, id, x, y, size) {
  const p = NIIM_PICTOS.find(o => o.id === id);
  if (!p) return;
  const k = size / 24;
  ctx.save();
  ctx.translate(x, y); ctx.scale(k, k);
  ctx.lineWidth = 2.3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [mode, d] of p.d) {
    const path = new Path2D(d);
    if (mode === 's') { ctx.strokeStyle = '#000'; ctx.stroke(path); }
    else { ctx.fillStyle = mode === 'w' ? '#fff' : '#000'; ctx.fill(path); }
  }
  ctx.restore();
}
