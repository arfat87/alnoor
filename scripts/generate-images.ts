import fs from 'node:fs';
import path from 'node:path';
import { launchAlnoorBrowser } from './browser-launch';

type SilhouetteKind = 'hero' | 'suit' | 'kurti' | 'shawl' | 'dupatta' | 'men' | 'kids';
type TextureKind = 'khaddar' | 'chiffon' | 'cotton' | 'jamawar' | 'organza' | 'silk';

interface ImageSpec {
  filename: string;
  width: number;
  height: number;
  backdrop: string;
  backdropDeep: string;
  garmentPrimary: string;
  garmentSecondary: string;
  accentGold: string;
  embroideryColor: string;
  silhouette: SilhouetteKind;
  texture: TextureKind;
  title: string;
  kicker: string;
  motif: 'floral' | 'geometric' | 'paisley' | 'chikankari' | 'pintuck';
}

const IMAGE_SPECS: ImageSpec[] = [
  {
    filename: 'hero-winter.png',
    width: 1000,
    height: 1250,
    backdrop: '#E8D3D6',
    backdropDeep: '#D5B5BA',
    garmentPrimary: '#5B1A2B',
    garmentSecondary: '#7E293E',
    accentGold: '#D9B26A',
    embroideryColor: '#F3E3C3',
    silhouette: 'hero',
    texture: 'jamawar',
    title: 'WINTER & WEDDING EDIT',
    kicker: 'ALNOOR · PAKISTANI STYLE · MADE IN INDIA',
    motif: 'paisley',
  },
  {
    filename: 'noor-khaddar.png',
    width: 900,
    height: 1200,
    backdrop: '#EFE0CE',
    backdropDeep: '#DEC6AC',
    garmentPrimary: '#5B1A2B',
    garmentSecondary: '#3E101C',
    accentGold: '#D9B26A',
    embroideryColor: '#F2DCAD',
    silhouette: 'suit',
    texture: 'khaddar',
    title: 'Noor Khaddar Suit',
    kicker: 'WINTER KHADDAR · EMBROIDERED',
    motif: 'floral',
  },
  {
    filename: 'ruhani-khaddar.png',
    width: 900,
    height: 1200,
    backdrop: '#EFE0CE',
    backdropDeep: '#D9C3A8',
    garmentPrimary: '#1A4738',
    garmentSecondary: '#113026',
    accentGold: '#D9B26A',
    embroideryColor: '#EBD399',
    silhouette: 'suit',
    texture: 'khaddar',
    title: 'Ruhani Velvet-Trim Suit',
    kicker: 'WINTER KHADDAR · VELVET TRIM',
    motif: 'paisley',
  },
  {
    filename: 'hina-khaddar.png',
    width: 900,
    height: 1200,
    backdrop: '#EFE0CE',
    backdropDeep: '#DFC7AA',
    garmentPrimary: '#8F3A26',
    garmentSecondary: '#6A2718',
    accentGold: '#D9B26A',
    embroideryColor: '#FAF0DA',
    silhouette: 'suit',
    texture: 'khaddar',
    title: 'Hina Terracotta Suit',
    kicker: 'WINTER KHADDAR · PRINTED & WORK',
    motif: 'geometric',
  },
  {
    filename: 'zoya-chiffon.png',
    width: 900,
    height: 1200,
    backdrop: '#E8D3D6',
    backdropDeep: '#D7B7BD',
    garmentPrimary: '#984C5C',
    garmentSecondary: '#73313F',
    accentGold: '#E4C27D',
    embroideryColor: '#FFF4DC',
    silhouette: 'suit',
    texture: 'chiffon',
    title: 'Zoya Chiffon Zari Suit',
    kicker: 'CHIFFON & FORMALS · ZARI',
    motif: 'floral',
  },
  {
    filename: 'nargis-chiffon.png',
    width: 900,
    height: 1200,
    backdrop: '#E8D3D6',
    backdropDeep: '#D8BEC3',
    garmentPrimary: '#F3EBDD',
    garmentSecondary: '#DFCFAF',
    accentGold: '#B8893A',
    embroideryColor: '#C99B49',
    silhouette: 'suit',
    texture: 'organza',
    title: 'Nargis Ivory Organza Suit',
    kicker: 'CHIFFON & FORMALS · FESTIVE',
    motif: 'paisley',
  },
  {
    filename: 'meher-cotton.png',
    width: 900,
    height: 1200,
    backdrop: '#E4E0CC',
    backdropDeep: '#CEC9AD',
    garmentPrimary: '#6F826E',
    garmentSecondary: '#4F614E',
    accentGold: '#C8A35C',
    embroideryColor: '#FAF6EB',
    silhouette: 'suit',
    texture: 'cotton',
    title: 'Meher Swiss Lawn Suit',
    kicker: 'COTTON & LAWN · EMBROIDERED',
    motif: 'floral',
  },
  {
    filename: 'fiza-cotton.png',
    width: 900,
    height: 1200,
    backdrop: '#E4E0CC',
    backdropDeep: '#D1CCB0',
    garmentPrimary: '#7F9EB2',
    garmentSecondary: '#5A798E',
    accentGold: '#C9A86A',
    embroideryColor: '#FFFFFF',
    silhouette: 'suit',
    texture: 'cotton',
    title: 'Fiza Chikankari Suit',
    kicker: 'COTTON & LAWN · CHIKANKARI',
    motif: 'chikankari',
  },
  {
    filename: 'tara-cotton.png',
    width: 900,
    height: 1200,
    backdrop: '#E4E0CC',
    backdropDeep: '#D4CEB4',
    garmentPrimary: '#B87A24',
    garmentSecondary: '#8A5612',
    accentGold: '#5B1A2B',
    embroideryColor: '#FDF4E1',
    silhouette: 'suit',
    texture: 'cotton',
    title: 'Tara Mustard Lawn Suit',
    kicker: 'COTTON & LAWN · 3-PIECE',
    motif: 'geometric',
  },
  {
    filename: 'sana-kurti.png',
    width: 900,
    height: 1200,
    backdrop: '#DCD6E0',
    backdropDeep: '#C7BED0',
    garmentPrimary: '#66405D',
    garmentSecondary: '#472940',
    accentGold: '#D9B26A',
    embroideryColor: '#F3DFC1',
    silhouette: 'kurti',
    texture: 'silk',
    title: 'Sana Plum Kurti Set',
    kicker: 'KURTI SETS · STITCHED',
    motif: 'floral',
  },
  {
    filename: 'kiran-kurti.png',
    width: 900,
    height: 1200,
    backdrop: '#DCD6E0',
    backdropDeep: '#C5BDCE',
    garmentPrimary: '#295E66',
    garmentSecondary: '#1B4349',
    accentGold: '#D9B26A',
    embroideryColor: '#ECE0C6',
    silhouette: 'kurti',
    texture: 'cotton',
    title: 'Kiran Teal Pintuck Set',
    kicker: 'KURTI SETS · PINTUCK',
    motif: 'pintuck',
  },
  {
    filename: 'aayat-shawl.png',
    width: 900,
    height: 1200,
    backdrop: '#F1DDC9',
    backdropDeep: '#DFC3A7',
    garmentPrimary: '#5A1B2B',
    garmentSecondary: '#3C0F1A',
    accentGold: '#D9B26A',
    embroideryColor: '#EBD197',
    silhouette: 'shawl',
    texture: 'jamawar',
    title: 'Aayat Jamawar Shawl',
    kicker: 'SHAWLS & DUPATTAS · WOVEN',
    motif: 'paisley',
  },
  {
    filename: 'zari-dupatta.png',
    width: 900,
    height: 1200,
    backdrop: '#F1DDC9',
    backdropDeep: '#E2C6AB',
    garmentPrimary: '#E3B69D',
    garmentSecondary: '#C89276',
    accentGold: '#9E7328',
    embroideryColor: '#FFF5E1',
    silhouette: 'dupatta',
    texture: 'organza',
    title: 'Zari Organza Dupatta',
    kicker: 'SHAWLS & DUPATTAS · ORGANZA',
    motif: 'floral',
  },
  {
    filename: 'aarav-men.png',
    width: 900,
    height: 1200,
    backdrop: '#D9E2DD',
    backdropDeep: '#C0CEC6',
    garmentPrimary: '#2E3439',
    garmentSecondary: '#1E2226',
    accentGold: '#D9B26A',
    embroideryColor: '#EFE6D5',
    silhouette: 'men',
    texture: 'silk',
    title: 'Aarav Cotton-Silk Kurta',
    kicker: 'MEN · KURTA PYJAMA',
    motif: 'pintuck',
  },
  {
    filename: 'zayn-kids.png',
    width: 900,
    height: 1200,
    backdrop: '#D9E2DD',
    backdropDeep: '#C2D0C8',
    garmentPrimary: '#546E5A',
    garmentSecondary: '#3A4F3F',
    accentGold: '#D9B26A',
    embroideryColor: '#F7EDD6',
    silhouette: 'kids',
    texture: 'silk',
    title: 'Zayn Festive Kids Kurta',
    kicker: 'KIDS · FESTIVE KURTA SET',
    motif: 'geometric',
  },
];

function buildGarmentSvg(spec: ImageSpec): string {
  const {
    garmentPrimary,
    garmentSecondary,
    accentGold,
    embroideryColor,
    silhouette,
    motif,
    texture,
  } = spec;

  const patternSvg =
    motif === 'paisley'
      ? `
      <pattern id="motifPat" width="44" height="44" patternUnits="userSpaceOnUse">
        <path d="M22 8 C30 8, 34 18, 28 28 C23 36, 14 34, 14 25 C14 18, 19 14, 22 14 C25 14, 26 19, 22 22" fill="none" stroke="${embroideryColor}" stroke-width="1.2" opacity="0.48"/>
        <circle cx="22" cy="20" r="2" fill="${accentGold}" opacity="0.65"/>
        <circle cx="8" cy="8" r="1.2" fill="${accentGold}" opacity="0.4"/>
      </pattern>`
      : motif === 'chikankari'
        ? `
      <pattern id="motifPat" width="36" height="36" patternUnits="userSpaceOnUse">
        <circle cx="18" cy="18" r="4" fill="none" stroke="${embroideryColor}" stroke-width="1.3" opacity="0.72"/>
        <path d="M18 8 L20 14 L18 16 L16 14 Z M18 28 L20 22 L18 20 L16 22 Z M8 18 L14 16 L16 18 L14 20 Z M28 18 L22 16 L20 18 L22 20 Z" fill="${embroideryColor}" opacity="0.55"/>
      </pattern>`
        : motif === 'pintuck'
          ? `
      <pattern id="motifPat" width="16" height="40" patternUnits="userSpaceOnUse">
        <line x1="4" y1="0" x2="4" y2="40" stroke="${embroideryColor}" stroke-width="0.9" opacity="0.28"/>
        <line x1="12" y1="0" x2="12" y2="40" stroke="${accentGold}" stroke-width="0.7" opacity="0.24"/>
      </pattern>`
          : motif === 'geometric'
            ? `
      <pattern id="motifPat" width="34" height="34" patternUnits="userSpaceOnUse">
        <polygon points="17,3 31,17 17,31 3,17" fill="none" stroke="${embroideryColor}" stroke-width="1.1" opacity="0.4"/>
        <circle cx="17" cy="17" r="2.2" fill="${accentGold}" opacity="0.55"/>
      </pattern>`
            : `
      <pattern id="motifPat" width="40" height="40" patternUnits="userSpaceOnUse">
        <path d="M20 10 Q26 16 20 22 Q14 16 20 10 Z M10 20 Q16 26 22 20 Q16 14 10 20 Z" fill="none" stroke="${embroideryColor}" stroke-width="1.1" opacity="0.45"/>
        <circle cx="20" cy="20" r="2.2" fill="${accentGold}" opacity="0.65"/>
        <circle cx="6" cy="34" r="1.4" fill="${embroideryColor}" opacity="0.35"/>
      </pattern>`;

  const weaveOverlay =
    texture === 'khaddar'
      ? `<pattern id="weavePat" width="6" height="6" patternUnits="userSpaceOnUse">
          <line x1="0" y1="2" x2="6" y2="2" stroke="#000" stroke-width="0.5" opacity="0.07"/>
          <line x1="3" y1="0" x2="3" y2="6" stroke="#fff" stroke-width="0.5" opacity="0.06"/>
        </pattern>`
      : texture === 'chiffon' || texture === 'organza'
        ? `<pattern id="weavePat" width="8" height="8" patternUnits="userSpaceOnUse">
            <path d="M0 4 Q4 2 8 4" fill="none" stroke="#fff" stroke-width="0.6" opacity="0.12"/>
          </pattern>`
        : `<pattern id="weavePat" width="5" height="5" patternUnits="userSpaceOnUse">
            <rect width="5" height="5" fill="none"/>
            <line x1="0" y1="0" x2="5" y2="5" stroke="#fff" stroke-width="0.35" opacity="0.05"/>
          </pattern>`;

  if (silhouette === 'shawl' || silhouette === 'dupatta') {
    const isShawl = silhouette === 'shawl';
    return `
    <svg viewBox="0 0 600 820" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <defs>
        ${patternSvg}
        ${weaveOverlay}
        <linearGradient id="drapeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${garmentPrimary}"/>
          <stop offset="55%" stop-color="${garmentSecondary}"/>
          <stop offset="100%" stop-color="${garmentPrimary}"/>
        </linearGradient>
        <filter id="softShadow" x="-15%" y="-10%" width="130%" height="125%">
          <feDropShadow dx="0" dy="18" stdDeviation="16" flood-color="#2B1A1E" flood-opacity="0.18"/>
        </filter>
      </defs>
      <!-- Studio Pedestal Shadow -->
      <ellipse cx="300" cy="765" rx="185" ry="20" fill="#2B1A1E" opacity="0.13"/>
      <!-- Draped Fold Back Layer -->
      <path d="M165 110 C220 75, 380 75, 435 110 L475 720 C410 745, 330 725, 295 745 C240 725, 175 742, 125 715 Z"
            fill="${garmentSecondary}" opacity="0.88" filter="url(#softShadow)"/>
      <!-- Main Flowing Shawl / Dupatta -->
      <path d="M190 92 C250 68, 365 72, 425 104 L455 685 C390 715, 315 692, 270 712 C215 692, 165 708, 138 678 Z"
            fill="url(#drapeGrad)" opacity="${isShawl ? '0.98' : '0.86'}"/>
      <path d="M190 92 C250 68, 365 72, 425 104 L455 685 C390 715, 315 692, 270 712 C215 692, 165 708, 138 678 Z"
            fill="url(#motifPat)"/>
      <path d="M190 92 C250 68, 365 72, 425 104 L455 685 C390 715, 315 692, 270 712 C215 692, 165 708, 138 678 Z"
            fill="url(#weavePat)"/>
      <!-- Vertical Drape Folds -->
      <path d="M250 96 C238 280, 232 490, 215 702" stroke="#000" stroke-width="14" opacity="0.09" fill="none"/>
      <path d="M312 88 C320 280, 326 490, 318 706" stroke="#fff" stroke-width="10" opacity="0.08" fill="none"/>
      <path d="M374 96 C382 290, 396 495, 405 694" stroke="#000" stroke-width="12" opacity="0.08" fill="none"/>
      <!-- Zari Pallu Border -->
      <path d="M142 622 C200 644, 240 636, 272 652 C320 634, 385 654, 452 628 L455 685 C390 715, 315 692, 270 712 C215 692, 165 708, 138 678 Z"
            fill="${accentGold}" opacity="0.82"/>
      <path d="M141 640 C200 662, 240 654, 272 670 C320 652, 385 672, 453 646"
            stroke="${embroideryColor}" stroke-width="2.5" stroke-dasharray="6 5" fill="none"/>
      <!-- Tassels -->
      ${Array.from({ length: 14 })
        .map((_, idx) => {
          const x = 152 + idx * 22;
          return `<line x1="${x}" y1="698" x2="${x}" y2="730" stroke="${accentGold}" stroke-width="2.2" opacity="0.88"/>
                  <circle cx="${x}" cy="732" r="2.8" fill="${garmentPrimary}"/>`;
        })
        .join('')}
    </svg>`;
  }

  if (silhouette === 'men' || silhouette === 'kids') {
    const scale = silhouette === 'kids' ? 'transform="translate(42, 48) scale(0.86)"' : '';
    return `
    <svg viewBox="0 0 600 820" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <defs>
        ${patternSvg}
        ${weaveOverlay}
        <linearGradient id="kurtaGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${garmentPrimary}"/>
          <stop offset="100%" stop-color="${garmentSecondary}"/>
        </linearGradient>
        <filter id="softShadow" x="-15%" y="-10%" width="130%" height="125%">
          <feDropShadow dx="0" dy="18" stdDeviation="16" flood-color="#2B1A1E" flood-opacity="0.16"/>
        </filter>
      </defs>
      <ellipse cx="300" cy="770" rx="145" ry="18" fill="#2B1A1E" opacity="0.12"/>
      <g ${scale}>
        <!-- Pyjama / Churidar Bottom -->
        <path d="M230 500 L288 500 L276 742 L224 742 Z" fill="#F4EDE0" stroke="#DDD2BE" stroke-width="1"/>
        <path d="M312 500 L370 500 L376 742 L324 742 Z" fill="#F4EDE0" stroke="#DDD2BE" stroke-width="1"/>
        <!-- Sleeves -->
        <path d="M196 142 L134 398 L174 410 L218 225 Z" fill="${garmentSecondary}" filter="url(#softShadow)"/>
        <path d="M404 142 L466 398 L426 410 L382 225 Z" fill="${garmentSecondary}" filter="url(#softShadow)"/>
        <!-- Straight Kurta Body -->
        <path d="M196 142 Q300 112 404 142 L416 565 L210 565 L184 565 Z" fill="url(#kurtaGrad)" filter="url(#softShadow)"/>
        <path d="M196 142 Q300 112 404 142 L416 565 L184 565 Z" fill="url(#motifPat)"/>
        <path d="M196 142 Q300 112 404 142 L416 565 L184 565 Z" fill="url(#weavePat)"/>
        <!-- Band Collar & Embroidered Placket -->
        <path d="M254 126 Q300 146 346 126 L342 106 Q300 124 258 106 Z" fill="${garmentSecondary}" stroke="${accentGold}" stroke-width="1.5"/>
        <rect x="284" y="138" width="32" height="148" fill="${garmentSecondary}" stroke="${accentGold}" stroke-width="1.6"/>
        <line x1="300" y1="148" x2="300" y2="278" stroke="${embroideryColor}" stroke-width="1.2" stroke-dasharray="4 4"/>
        <circle cx="300" cy="166" r="3.5" fill="${accentGold}"/>
        <circle cx="300" cy="196" r="3.5" fill="${accentGold}"/>
        <circle cx="300" cy="226" r="3.5" fill="${accentGold}"/>
        <circle cx="300" cy="256" r="3.5" fill="${accentGold}"/>
        <!-- Cuff trims -->
        <rect x="134" y="388" width="42" height="14" transform="rotate(14 134 388)" fill="${accentGold}" opacity="0.85"/>
        <rect x="424" y="398" width="42" height="14" transform="rotate(-14 424 398)" fill="${accentGold}" opacity="0.85"/>
        <!-- Side Slits -->
        <line x1="190" y1="450" x2="184" y2="565" stroke="${accentGold}" stroke-width="1.5" opacity="0.55"/>
        <line x1="410" y1="450" x2="416" y2="565" stroke="${accentGold}" stroke-width="1.5" opacity="0.55"/>
      </g>
    </svg>`;
  }

  // Default: Women's Pakistani-style Suit / Kurti / Hero Editorial Ensemble
  const isKurti = silhouette === 'kurti';
  const isHero = silhouette === 'hero';
  return `
  <svg viewBox="0 0 600 820" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <defs>
      ${patternSvg}
      ${weaveOverlay}
      <linearGradient id="kameezGrad" x1="15%" y1="0%" x2="85%" y2="100%">
        <stop offset="0%" stop-color="${garmentPrimary}"/>
        <stop offset="55%" stop-color="${garmentSecondary}"/>
        <stop offset="100%" stop-color="${garmentPrimary}"/>
      </linearGradient>
      <linearGradient id="dupattaGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${garmentSecondary}" stop-opacity="0.92"/>
        <stop offset="100%" stop-color="${garmentPrimary}" stop-opacity="0.72"/>
      </linearGradient>
      <filter id="softShadow" x="-15%" y="-10%" width="130%" height="125%">
        <feDropShadow dx="0" dy="18" stdDeviation="16" flood-color="#2B1A1E" flood-opacity="0.18"/>
      </filter>
    </defs>

    <!-- Studio Floor Shadow -->
    <ellipse cx="300" cy="774" rx="175" ry="20" fill="#2B1A1E" opacity="0.14"/>

    <!-- Wide Pakistani Trouser / Gharara / Palazzo -->
    <path d="M215 520 L292 520 L282 748 L192 748 Z" fill="${garmentSecondary}" opacity="0.92"/>
    <path d="M308 520 L385 520 L408 748 L318 748 Z" fill="${garmentSecondary}" opacity="0.92"/>
    <rect x="192" y="730" width="90" height="18" fill="${accentGold}" opacity="0.75"/>
    <rect x="318" y="730" width="90" height="18" fill="${accentGold}" opacity="0.75"/>

    <!-- Sleeves -->
    <path d="M204 142 L130 412 L176 426 L222 232 Z" fill="${garmentPrimary}" filter="url(#softShadow)"/>
    <path d="M396 142 L470 412 L424 426 L378 232 Z" fill="${garmentPrimary}" filter="url(#softShadow)"/>
    <path d="M133 398 L178 411 L175 426 L130 412 Z" fill="${accentGold}" opacity="0.9"/>
    <path d="M467 398 L422 411 L425 426 L470 412 Z" fill="${accentGold}" opacity="0.9"/>

    <!-- Kameez / Kurti Main Silhouette -->
    <path d="M204 142 Q300 116 396 142 L386 285 L426 ${isKurti ? '555' : '615'} L174 ${isKurti ? '555' : '615'} L214 285 Z"
          fill="url(#kameezGrad)" filter="url(#softShadow)"/>
    <path d="M204 142 Q300 116 396 142 L386 285 L426 ${isKurti ? '555' : '615'} L174 ${isKurti ? '555' : '615'} L214 285 Z"
          fill="url(#motifPat)"/>
    <path d="M204 142 Q300 116 396 142 L386 285 L426 ${isKurti ? '555' : '615'} L174 ${isKurti ? '555' : '615'} L214 285 Z"
          fill="url(#weavePat)"/>

    <!-- Intricate Neckline Yoke Embroidery -->
    <path d="M254 130 Q300 164 346 130 L338 258 Q300 282 262 258 Z"
          fill="${garmentSecondary}" stroke="${accentGold}" stroke-width="2" opacity="0.92"/>
    <path d="M270 144 Q300 172 330 144 L324 236 Q300 256 276 236 Z"
          fill="none" stroke="${embroideryColor}" stroke-width="1.4" stroke-dasharray="4 3"/>
    <circle cx="300" cy="186" r="6" fill="${accentGold}"/>
    <circle cx="300" cy="212" r="4" fill="${embroideryColor}"/>
    <circle cx="300" cy="234" r="3" fill="${accentGold}"/>

    <!-- Daman Scalloped Zari Border -->
    <rect x="174" y="${isKurti ? '515' : '568'}" width="252" height="44" fill="${accentGold}" opacity="0.88"/>
    <line x1="174" y1="${isKurti ? '524' : '577'}" x2="426" y2="${isKurti ? '524' : '577'}" stroke="${embroideryColor}" stroke-width="2" stroke-dasharray="6 4"/>
    <line x1="174" y1="${isKurti ? '548' : '602'}" x2="426" y2="${isKurti ? '548' : '602'}" stroke="${garmentPrimary}" stroke-width="2"/>

    <!-- Flowing Pakistani Dupatta / Winter Shawl Drape -->
    <path d="M358 130 C435 162, 488 295, 472 520 C464 622, 428 698, 392 738 L334 720 C366 645, 392 500, 392 355 C354 318, 250 262, 166 240 L190 154 C252 178, 326 172, 358 130 Z"
          fill="url(#dupattaGrad)" filter="url(#softShadow)"/>
    <path d="M358 130 C435 162, 488 295, 472 520 C464 622, 428 698, 392 738 L334 720 C366 645, 392 500, 392 355 C354 318, 250 262, 166 240 L190 154 C252 178, 326 172, 358 130 Z"
          fill="url(#motifPat)" opacity="0.85"/>
    <!-- Dupatta Gold Kinari Edge -->
    <path d="M358 130 C435 162, 488 295, 472 520 C464 622, 428 698, 392 738"
          stroke="${accentGold}" stroke-width="${isHero ? '6' : '4'}" fill="none"/>
    <path d="M334 720 L392 738" stroke="${embroideryColor}" stroke-width="5"/>
  </svg>`;
}

function buildHtmlDocument(spec: ImageSpec): string {
  const isHero = spec.silhouette === 'hero';
  const garmentSvg = buildGarmentSvg(spec);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${spec.width}px;
    height: ${spec.height}px;
    overflow: hidden;
    font-family: Georgia, 'Times New Roman', serif;
  }
  .frame {
    position: relative;
    width: 100%;
    height: 100%;
    background: radial-gradient(circle at 50% 34%, ${spec.backdrop} 0%, ${spec.backdropDeep} 100%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  .arch-backdrop {
    position: absolute;
    top: ${isHero ? '44px' : '52px'};
    left: 50%;
    transform: translateX(-50%);
    width: ${isHero ? '84%' : '82%'};
    height: ${isHero ? '88%' : '86%'};
    border-radius: 999px 999px 0 0;
    border: 1.5px solid rgba(91, 26, 43, 0.16);
    background: radial-gradient(ellipse at 50% 25%, rgba(255, 253, 248, 0.55), rgba(255, 253, 248, 0.08) 70%);
  }
  .inner-arch {
    position: absolute;
    inset: 14px;
    border-radius: 999px 999px 0 0;
    border: 1px dashed rgba(122, 85, 24, 0.28);
  }
  .studio-light {
    position: absolute;
    top: -120px;
    left: 50%;
    transform: translateX(-50%);
    width: 720px;
    height: 560px;
    background: radial-gradient(circle, rgba(255, 253, 248, 0.45) 0%, transparent 70%);
    pointer-events: none;
  }
  .garment-stage {
    position: relative;
    z-index: 2;
    width: ${isHero ? '82%' : '84%'};
    height: ${isHero ? '80%' : '80%'};
    margin-top: ${isHero ? '-20px' : '-28px'};
  }
  .editorial-caption {
    position: absolute;
    bottom: ${isHero ? '36px' : '30px'};
    left: 50%;
    transform: translateX(-50%);
    z-index: 4;
    width: 82%;
    text-align: center;
    background: rgba(255, 253, 248, 0.88);
    border: 1px solid rgba(91, 26, 43, 0.18);
    padding: 12px 18px;
  }
  .kicker {
    font-family: Arial, sans-serif;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.18em;
    color: #7A5518;
    text-transform: uppercase;
  }
  .title {
    margin-top: 4px;
    font-size: ${isHero ? '28px' : '24px'};
    font-weight: 600;
    color: #5B1A2B;
    letter-spacing: 0.02em;
  }
  .corner-mark {
    position: absolute;
    top: 24px;
    right: 28px;
    z-index: 4;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.24em;
    color: rgba(91, 26, 43, 0.55);
  }
</style>
</head>
<body>
  <div class="frame">
    <div class="studio-light"></div>
    <div class="arch-backdrop"><div class="inner-arch"></div></div>
    <div class="corner-mark">ALNOOR</div>
    <div class="garment-stage">${garmentSvg}</div>
    <div class="editorial-caption">
      <div class="kicker">${spec.kicker}</div>
      <div class="title">${spec.title}</div>
    </div>
  </div>
</body>
</html>`;
}

async function main() {
  const outDir = path.resolve(process.cwd(), 'public', 'images');
  fs.mkdirSync(outDir, { recursive: true });

  const browser = await launchAlnoorBrowser();
  try {
    const context = await browser.newContext({
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    for (const spec of IMAGE_SPECS) {
      await page.setViewportSize({ width: spec.width, height: spec.height });
      await page.setContent(buildHtmlDocument(spec), { waitUntil: 'load' });
      const outPath = path.join(outDir, spec.filename);
      await page.screenshot({ path: outPath, type: 'png' });

      const stats = fs.statSync(outPath);
      if (stats.size <= 10 * 1024) {
        throw new Error(`Generated image ${spec.filename} is too small (${stats.size} bytes)`);
      }
      console.log(`Generated ${spec.filename} (${spec.width}x${spec.height}) -> ${stats.size} bytes`);
    }

    await context.close();
  } finally {
    await browser.close();
  }

  // Final verification of all 15 files
  for (const spec of IMAGE_SPECS) {
    const p = path.join(outDir, spec.filename);
    if (!fs.existsSync(p)) {
      throw new Error(`Missing generated image: ${p}`);
    }
    const size = fs.statSync(p).size;
    if (size <= 10 * 1024) {
      throw new Error(`Image ${spec.filename} is <= 10 KB (${size} bytes)`);
    }
  }

  console.log(`Successfully generated and verified all ${IMAGE_SPECS.length} ALNOOR editorial PNGs.`);
}

main().catch((err) => {
  console.error('Image generation failed:', err);
  process.exit(1);
});
