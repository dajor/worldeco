export const ISO_X = Math.sqrt(3) / 2;

export function iso(x, y, z = 0) {
  return { x: (x - y) * ISO_X, y: (x + y) * 0.5 - z };
}

export function makeRng(seed = 12345) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const ISLAND_POLY = [
  [110, 390], [205, 190], [445, 85], [765, 55], [1110, 65], [1420, 135], [1570, 310],
  [1600, 610], [1570, 975], [1435, 1135], [1190, 1235], [895, 1275], [610, 1260],
  [355, 1185], [165, 1060], [88, 820], [86, 565]
];

export const RIVER_POINTS = [
  [310, 55], [335, 175], [405, 285], [425, 405], [485, 515], [465, 635],
  [515, 745], [500, 865], [560, 980], [590, 1095], [635, 1275]
];

export const ZONE_SHAPES = [
  {
    varIndex: 0, id: 'nature', title: 'Ökologischer Raum', subtitle: 'Wald, Flussauen & Kreisläufe',
    pin: { x: 295, y: 275 },
    poly: [[115, 390], [205, 190], [445, 85], [555, 88], [555, 435], [115, 515]]
  },
  {
    varIndex: 3, id: 'campus', title: 'Bildungs- & Wissenschaftscampus', subtitle: 'Schule, Hochschule & Medien',
    pin: { x: 745, y: 215 },
    poly: [[565, 88], [965, 68], [975, 425], [565, 435]]
  },
  {
    varIndex: 1, id: 'industry', title: 'Industrie- & Hafenwirtschaft', subtitle: 'Fabriken, Logistik, Flugknoten',
    pin: { x: 1255, y: 300 },
    poly: [[980, 75], [1420, 140], [1570, 310], [1585, 605], [990, 590]]
  },
  {
    varIndex: 7, id: 'civic', title: 'Regierungsviertel', subtitle: 'Parlament, Ministerien & Platz',
    pin: { x: 615, y: 545 },
    poly: [[435, 445], [780, 445], [775, 715], [415, 715]]
  },
  {
    varIndex: 2, id: 'ecology', title: 'Fluss- & Umweltmonitoring', subtitle: 'Gewässer, Klärwerk & Landwirtschaft',
    pin: { x: 495, y: 790 },
    poly: [[105, 530], [425, 530], [415, 715], [765, 725], [755, 1045], [360, 1180], [165, 1060], [88, 820], [86, 565]]
  },
  {
    varIndex: 5, id: 'family', title: 'Familien- & Gesundheitsquartier', subtitle: 'Kliniken, Kitas & Generationen',
    pin: { x: 835, y: 935 },
    poly: [[780, 725], [945, 725], [945, 1020], [770, 1045]]
  },
  {
    varIndex: 4, id: 'living', title: 'Lebensqualitäts-Quartier', subtitle: 'Wohnen, Kultur, Parks & Versorgung',
    pin: { x: 1030, y: 825 },
    poly: [[950, 725], [1190, 725], [1190, 1015], [950, 1020]]
  },
  {
    varIndex: 6, id: 'density', title: 'Stadtzentrum & Dichte', subtitle: 'Hochhäuser, Markt & Mobilität',
    pin: { x: 1110, y: 945 },
    poly: [[1040, 825], [1205, 815], [1210, 1040], [1035, 1040]]
  }
];

export const ROAD_LOOPS = [
  { width: 24, closed: true, points: [[170, 485], [440, 430], [980, 430], [1030, 565], [1210, 605], [1210, 1000], [1030, 1085], [600, 1085], [545, 1060], [180, 1055], [140, 835], [170, 485]] },
  { width: 21, closed: false, points: [[205, 565], [430, 555], [770, 565], [1215, 575], [1500, 590]] },
  { width: 20, closed: false, points: [[775, 240], [785, 455], [785, 715], [785, 1090]] },
  { width: 18, closed: false, points: [[955, 610], [955, 805], [960, 1060]] },
  { width: 18, closed: false, points: [[1065, 605], [1065, 1080]] },
  { width: 17, closed: false, points: [[760, 790], [1185, 790], [1320, 795], [1510, 795]] },
  { width: 17, closed: false, points: [[770, 905], [1175, 905]] },
  { width: 16, closed: false, points: [[1010, 265], [1450, 275]] },
  { width: 16, closed: false, points: [[1015, 375], [1490, 385]] },
  { width: 16, closed: false, points: [[1105, 155], [1105, 555]] },
  { width: 16, closed: false, points: [[1345, 175], [1345, 565]] },
  { width: 16, closed: false, points: [[555, 680], [760, 680], [770, 985]] },
  { width: 15, closed: false, points: [[1320, 690], [1515, 690]] }
];

export const RAIL_POINTS = [
  [230, 1140], [565, 1150], [960, 1145], [1230, 1115], [1515, 1070], [1530, 540], [1475, 195], [1020, 130], [615, 112], [260, 145], [155, 360], [120, 860], [230, 1140]
];

export const FLIGHT_LOOP = [
  [1130, 110], [1410, 145], [1510, 260], [1500, 530]
];

function prepPolyline(points, closed = false) {
  const pts = points.map(([x, y]) => ({ x, y }));
  const segments = [];
  let total = 0;
  const count = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    segments.push({ a, b, len, start: total });
    total += len;
  }
  return { pts, segments, total, closed };
}

export function samplePolyline(prep, distance, laneOffset = 0) {
  const total = prep.total;
  let d = prep.closed ? ((distance % total) + total) % total : Math.max(0, Math.min(total, distance));
  let seg = prep.segments[prep.segments.length - 1];
  for (const s of prep.segments) {
    if (d <= s.start + s.len) { seg = s; break; }
  }
  const t = seg.len ? (d - seg.start) / seg.len : 0;
  const dx = (seg.b.x - seg.a.x) / (seg.len || 1);
  const dy = (seg.b.y - seg.a.y) / (seg.len || 1);
  return {
    x: seg.a.x + (seg.b.x - seg.a.x) * t - dy * laneOffset,
    y: seg.a.y + (seg.b.y - seg.a.y) * t + dx * laneOffset,
    dx, dy
  };
}

const BUILDING_PALETTES = [
  { top: '#f4efe3', left: '#b8b7ad', right: '#d7d4c9', accent: '#b85c3d' },
  { top: '#e8eceb', left: '#9eaab0', right: '#c7d0d2', accent: '#2f6f73' },
  { top: '#f3dfc7', left: '#bd9270', right: '#d7b38f', accent: '#8d4934' },
  { top: '#e6ead9', left: '#a3ae8f', right: '#c7d0b5', accent: '#486d54' },
  { top: '#e7e3ef', left: '#9f9ab0', right: '#c7c1d4', accent: '#4e648c' }
];

export function buildWorldData(countryId = 'kybernetien') {
  const seed = countryId === 'kyborien' ? 9137 : countryId === 'kybinnien' ? 6203 : 4317;
  const rand = makeRng(seed);
  const pick = arr => arr[Math.floor(rand() * arr.length)];
  const range = (a, b) => a + rand() * (b - a);

  const districtPads = [
    { id: 'forest', poly: [[120, 385], [215, 195], [440, 100], [540, 105], [540, 420], [135, 495]], fill: '#b6c99b', edge: '#8fa87c', varIndex: 0 },
    { id: 'campus-pad', poly: [[575, 100], [955, 85], [960, 415], [575, 420]], fill: '#ded9ca', edge: '#bdb6a5', varIndex: 3 },
    { id: 'industry-pad', poly: [[995, 115], [1410, 160], [1550, 320], [1560, 565], [1005, 560]], fill: '#bfc4c2', edge: '#969e9e', varIndex: 1 },
    { id: 'civic-pad', poly: [[445, 455], [770, 455], [765, 705], [425, 705]], fill: '#ddd4bf', edge: '#bfb39b', varIndex: 7 },
    { id: 'living-pad', poly: [[795, 720], [1190, 720], [1190, 1015], [795, 1025]], fill: '#cfcfc5', edge: '#aeb0a6', varIndex: 4 },
    { id: 'farm-pad', poly: [[125, 565], [405, 560], [455, 1050], [345, 1150], [175, 1045], [105, 815]], fill: '#c8bd8e', edge: '#a99c6e', varIndex: 2 },
    { id: 'airport-pad', poly: [[1222, 580], [1572, 584], [1570, 1068], [1222, 1074]], fill: '#b8bdc2', edge: '#959ca4', varIndex: 1 }
  ];

  const buildings = [];
  const addBuilding = b => {
    const pal = b.palette || pick(BUILDING_PALETTES);
    buildings.push({ z: 0, w: 40, d: 36, h: 40, variant: 0, ...b, palette: pal, seed: Math.floor(rand() * 10000) });
  };

  addBuilding({ type: 'parliament', x: 555, y: 485, w: 112, d: 76, h: 54, varIndex: 7, label: 'Parlament', palette: { top: '#f7f3e8', left: '#bdb6a5', right: '#ddd6c6', accent: '#b4543c' } });
  addBuilding({ type: 'ministry', x: 452, y: 485, w: 68, d: 58, h: 42, varIndex: 7, label: 'Kanzlei', palette: BUILDING_PALETTES[1] });
  addBuilding({ type: 'ministry', x: 695, y: 480, w: 58, d: 62, h: 48, varIndex: 7, label: 'Ministerium', palette: BUILDING_PALETTES[3] });
  addBuilding({ type: 'dome', x: 655, y: 598, w: 48, d: 48, h: 32, varIndex: 7, label: 'Senat' });

  addBuilding({ type: 'university', x: 675, y: 145, w: 112, d: 72, h: 58, varIndex: 3, label: 'Hochschule', palette: { top: '#f6f0e2', left: '#b5ad9c', right: '#d9d1c0', accent: '#3d6689' } });
  addBuilding({ type: 'library', x: 835, y: 135, w: 68, d: 62, h: 44, varIndex: 3, label: 'Bibliothek', palette: BUILDING_PALETTES[1] });
  addBuilding({ type: 'school', x: 590, y: 255, w: 82, d: 58, h: 38, varIndex: 3, label: 'Schule', palette: BUILDING_PALETTES[0] });
  addBuilding({ type: 'school', x: 815, y: 250, w: 78, d: 56, h: 36, varIndex: 3, label: 'Forschungszentrum', palette: { top: '#e3edf0', left: '#8ea4ad', right: '#bccdd3', accent: '#2f8f68' } });
  addBuilding({ type: 'mediatower', x: 912, y: 225, w: 26, d: 26, h: 118, varIndex: 3, label: 'Medien' });

  addBuilding({ type: 'factory', x: 1030, y: 170, w: 96, d: 68, h: 42, varIndex: 1, label: 'Maschinenbau', smokestacks: 3, palette: { top: '#d9dedc', left: '#7e8b8f', right: '#aeb8ba', accent: '#c46a3c' } });
  addBuilding({ type: 'factory', x: 1180, y: 178, w: 110, d: 70, h: 46, varIndex: 1, label: 'Chemiewerk', smokestacks: 4, palette: { top: '#d8d4cb', left: '#8f8a80', right: '#b7b0a4', accent: '#d0933d' } });
  addBuilding({ type: 'factory', x: 1380, y: 195, w: 88, d: 68, h: 40, varIndex: 1, label: 'Montagewerk', smokestacks: 2, palette: BUILDING_PALETTES[1] });
  addBuilding({ type: 'factory', x: 1035, y: 315, w: 90, d: 58, h: 38, varIndex: 1, label: 'Stahl & Metall', smokestacks: 2, palette: BUILDING_PALETTES[1] });
  addBuilding({ type: 'powerplant', x: 1160, y: 310, w: 118, d: 72, h: 48, varIndex: 2, label: 'Kraftwerk', smokestacks: 2, palette: { top: '#d7d2c5', left: '#8d877d', right: '#b5afa3', accent: '#b8523c' } });
  addBuilding({ type: 'factory', x: 1380, y: 320, w: 102, d: 58, h: 36, varIndex: 1, label: 'Logistikhub', smokestacks: 0, palette: BUILDING_PALETTES[1] });
  addBuilding({ type: 'recycling', x: 1050, y: 468, w: 96, d: 62, h: 30, varIndex: 0, label: 'Kreislaufwirtschaft', smokestacks: 0, palette: { top: '#dfe9dc', left: '#8ba08c', right: '#b8cbb7', accent: '#2f8f68' } });
  addBuilding({ type: 'warehouse', x: 1215, y: 478, w: 88, d: 52, h: 28, varIndex: 1, label: 'Umschlag', palette: BUILDING_PALETTES[2] });
  addBuilding({ type: 'warehouse', x: 1375, y: 465, w: 110, d: 56, h: 30, varIndex: 1, label: 'Lagerhalle', palette: BUILDING_PALETTES[1] });

  const resCoords = [
    [815, 625, 36, 34, 52], [875, 625, 38, 32, 68], [1000, 620, 44, 34, 76], [1070, 625, 40, 34, 58], [1135, 625, 42, 34, 84],
    [815, 705, 34, 32, 44], [875, 710, 34, 30, 48], [1010, 700, 36, 34, 88], [1090, 700, 38, 34, 92], [1145, 700, 30, 32, 72],
    [815, 815, 32, 34, 46], [875, 815, 34, 32, 42], [985, 820, 38, 32, 64], [1095, 815, 34, 34, 54], [1140, 818, 34, 32, 48],
    [820, 940, 34, 32, 40], [875, 940, 34, 32, 45], [985, 935, 36, 34, 50], [1095, 940, 38, 34, 58], [1145, 938, 32, 30, 46]
  ];
  resCoords.forEach(([x, y, w, d, h], i) => {
    const type = (i === 3 || i === 12) ? 'hospital' : i % 4 === 0 ? 'townhouse' : 'residential';
    addBuilding({ type, x, y, w, d, h: type === 'hospital' ? 46 : h, varIndex: type === 'hospital' ? 4 : i % 3 === 0 ? 6 : 4, label: type === 'hospital' ? (i === 3 ? 'Krankenhaus' : 'Klinikum') : '' });
  });

  addBuilding({ type: 'familycenter', x: 810, y: 865, w: 48, d: 38, h: 24, varIndex: 5, label: 'Familienzentrum', palette: BUILDING_PALETTES[2] });
  addBuilding({ type: 'museum', x: 822, y: 1035, w: 66, d: 38, h: 26, varIndex: 4, label: 'Kulturhaus', palette: BUILDING_PALETTES[4] });
  addBuilding({ type: 'market', x: 1000, y: 865, w: 58, d: 44, h: 20, varIndex: 6, label: 'Markthalle', palette: BUILDING_PALETTES[2] });

  addBuilding({ type: 'treatment', x: 515, y: 635, w: 50, d: 44, h: 22, varIndex: 2, label: 'Klärwerk', palette: { top: '#dce8e7', left: '#8fa5a6', right: '#b8cbcc', accent: '#3b7e88' } });
  addBuilding({ type: 'monitor', x: 540, y: 805, w: 34, d: 32, h: 36, varIndex: 2, label: 'Messstation', palette: BUILDING_PALETTES[1] });

  addBuilding({ type: 'barn', x: 175, y: 600, w: 48, d: 36, h: 28, varIndex: 1, label: 'Hof Nord', palette: { top: '#c65d43', left: '#8d3e2d', right: '#aa4b37', accent: '#f0dfc2' } });
  addBuilding({ type: 'silo', x: 245, y: 595, w: 24, d: 24, h: 52, varIndex: 1 });
  addBuilding({ type: 'silo', x: 275, y: 598, w: 24, d: 24, h: 46, varIndex: 1 });
  addBuilding({ type: 'barn', x: 180, y: 910, w: 52, d: 38, h: 30, varIndex: 1, palette: { top: '#c65d43', left: '#8d3e2d', right: '#aa4b37', accent: '#f0dfc2' } });
  addBuilding({ type: 'greenhouse', x: 280, y: 990, w: 76, d: 32, h: 16, varIndex: 0 });
  addBuilding({ type: 'greenhouse', x: 280, y: 1035, w: 76, d: 30, h: 16, varIndex: 0 });
  addBuilding({ type: 'windmill', x: 165, y: 770, w: 28, d: 28, h: 56, varIndex: 1, label: 'Alte Mühle' });

  addBuilding({ type: 'tower', x: 1550, y: 604, w: 28, d: 28, h: 82, varIndex: 1, label: 'Tower' });
  addBuilding({ type: 'hangar', x: 1245, y: 968, w: 84, d: 52, h: 32, varIndex: 1, label: 'Hangar A' });
  addBuilding({ type: 'hangar', x: 1360, y: 970, w: 88, d: 52, h: 34, varIndex: 1, label: 'Hangar B' });
  addBuilding({ type: 'hangar', x: 1470, y: 966, w: 58, d: 56, h: 30, varIndex: 1, label: 'Fracht' });

  for (let i = 0; i < 9; i++) {
    addBuilding({ type: 'containerstack', x: 715 + (i % 5) * 58, y: 1155 + Math.floor(i / 5) * 48, w: 44, d: 24, h: 18 + (i % 3) * 10, varIndex: 1, variant: i });
  }
  addBuilding({ type: 'harboroffice', x: 930, y: 1150, w: 74, d: 48, h: 30, varIndex: 1, label: 'Hafenamt', palette: BUILDING_PALETTES[1] });

  const trees = [];
  for (let i = 0; i < 240; i++) {
    let x, y;
    if (i < 150) {
      x = range(120, 515); y = range(115, 445);
      if (Math.hypot(x - 335, y - 230) < 55) continue;
    } else if (i < 205) {
      x = range(115, 395); y = range(40, 155);
      if (x > 300 && x < 390 && y < 95) continue;
    } else {
      x = range(560, 1200); y = range(65, 115);
    }
    trees.push({ x, y, r: range(13, 23), h: range(18, 34), seed: rand() * 100, kind: rand() > 0.35 ? 'broadleaf' : 'pine' });
  }
  const parkTrees = [];
  for (let i = 0; i < 64; i++) {
    const spots = [
      [range(440, 560), range(590, 700)], [range(930, 1190), range(590, 615)],
      [range(795, 945), range(705, 725)], [range(1195, 1225), range(700, 1010)],
      [range(380, 460), range(740, 1040)], [range(585, 670), range(860, 1010)]
    ];
    const [x, y] = spots[i % spots.length];
    parkTrees.push({ x: x + range(-5, 5), y: y + range(-4, 4), r: range(10, 17), h: range(14, 24), seed: rand() * 100, kind: 'broadleaf' });
  }
  trees.push(...parkTrees);

  const windSites = [
    [1085, 100], [1170, 108], [1260, 114], [1355, 124], [1445, 145],
    [1135, 48], [1235, 48], [1330, 58], [1430, 78]
  ].map(([x, y], i) => ({ x, y, threshold: [1, 4, 7, 10, 13, 16, 19, 22, 25][i], phase: rand() * 6.28, size: range(86, 102) }));

  const solarPanels = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 8; col++) {
      solarPanels.push({ x: 865 + col * 15, y: 48 + row * 14, threshold: Math.floor((row * 8 + col) / 36 * 24), phase: rand() * 6 });
    }
  }

  const fields = [
    { x: 125, y: 655, w: 105, d: 78, crop: '#c8b85d' }, { x: 245, y: 655, w: 105, d: 78, crop: '#8eaa58' },
    { x: 125, y: 745, w: 105, d: 78, crop: '#a4b768' }, { x: 255, y: 745, w: 112, d: 78, crop: '#d1bf68' },
    { x: 135, y: 835, w: 100, d: 65, crop: '#7d9b52' }, { x: 275, y: 835, w: 108, d: 65, crop: '#b6bd62' },
    { x: 385, y: 880, w: 72, d: 110, crop: '#8fa85d' }
  ];

  const cranes = [
    { x: 695, y: 1130, h: 78, color: '#d99735' }, { x: 790, y: 1135, h: 86, color: '#c75b3e' }, { x: 885, y: 1130, h: 74, color: '#d99735' }
  ];

  const preppedRoads = ROAD_LOOPS.map(r => ({ ...r, prep: prepPolyline(r.points, r.closed) }));
  const preppedRail = prepPolyline(RAIL_POINTS, true);
  const preppedRiver = prepPolyline(RIVER_POINTS, false);

  const vehicles = [];
  for (let i = 0; i < 86; i++) {
    const road = preppedRoads[i % preppedRoads.length];
    vehicles.push({
      road: i % preppedRoads.length, dist: rand() * road.prep.total,
      speed: range(22, 42), direction: i % 3 === 0 ? -1 : 1,
      lane: (i % 3 === 0 ? -1 : 1) * range(4.5, 7.2),
      type: i % 14 === 0 ? 'bus' : i % 7 === 0 ? 'truck' : i % 23 === 0 ? 'ambulance' : 'car',
      color: pick(['#f4f4f1', '#e4e6ea', '#c7ced8', '#9fb0bf', '#f4f4f1', '#d9dde3', '#c96b56', '#e2c05c'])
    });
  }

  const tractorPaths = [
    prepPolyline([[128, 650], [236, 650], [236, 735], [128, 735], [128, 650]], false),
    prepPolyline([[252, 742], [372, 742], [372, 826], [252, 826], [252, 742]], false),
    prepPolyline([[130, 832], [238, 832], [238, 902], [130, 902], [130, 832]], false)
  ];

  const peoplePaths = [
    prepPolyline([[500, 590], [695, 590], [710, 665], [495, 675], [500, 590]], false),
    prepPolyline([[565, 175], [810, 120], [925, 225], [790, 365], [590, 340], [565, 175]], false),
    prepPolyline([[800, 735], [1175, 735], [1175, 1010], [800, 1010], [800, 735]], false),
    prepPolyline([[450, 450], [770, 450], [770, 700], [440, 700], [450, 450]], false),
    prepPolyline([[235, 520], [430, 530], [610, 575], [780, 565]], false),
    prepPolyline([[640, 1110], [1010, 1110], [1110, 1175], [740, 1200], [640, 1110]], false),
    prepPolyline([[160, 560], [390, 550], [430, 720], [170, 740], [160, 560]], false),
    prepPolyline([[1015, 250], [1150, 255], [1280, 270], [1400, 280], [1420, 430], [1220, 440], [1050, 430], [1015, 250]], false),
    prepPolyline([[1260, 705], [1515, 705], [1520, 780], [1270, 780], [1260, 705]], false),
    prepPolyline([[650, 1120], [1120, 1120], [1180, 1190], [670, 1210], [650, 1120]], false)
  ];
  const people = [];
  const shirtColors = ['#d95f49', '#3e7397', '#e2b24b', '#4f8a69', '#7c659b', '#e7e2d4', '#bf6b3b', '#2f525b'];
  const skinColors = ['#f0c8a0', '#d9a277', '#b97b52', '#8d5b3d', '#f3d4b6'];
  for (let i = 0; i < 460; i++) {
    const pIdx = i % peoplePaths.length;
    people.push({
      path: pIdx, dist: rand() * peoplePaths[pIdx].total, speed: range(8, 17) * (i % 5 === 0 ? 1.25 : 1),
      direction: i % 2 ? 1 : -1, lane: range(-3.5, 3.5), phase: rand() * 6.28,
      shirt: pick(shirtColors), skin: pick(skinColors)
    });
  }

  const protestors = [];
  for (let i = 0; i < 150; i++) {
    const row = Math.floor(i / 15);
    const col = i % 15;
    protestors.push({
      x: 505 + col * 11 + range(-3, 3),
      y: 610 + row * 7.2 + range(-2, 2),
      phase: rand() * 6.28,
      placard: i % 3 === 0,
      color: pick(shirtColors), skin: pick(skinColors)
    });
  }

  const apronLoop = prepPolyline([[1260, 716], [1525, 716], [1525, 784], [1255, 784], [1260, 716]], true);
  const serviceVehicles = Array.from({ length: 16 }, (_, i) => ({
    prep: apronLoop, dist: (i / 16) * apronLoop.total, speed: range(14, 25),
    lane: i % 2 ? 3.5 : -3.5, color: i % 4 === 0 ? '#e8ece8' : '#e3ad35', type: i % 3 === 0 ? 'truck' : 'car'
  }));

  const tankSites = [
    [1020, 250], [1042, 250], [1064, 250], [1086, 250],
    [1200, 258], [1222, 258], [1244, 258], [1410, 425], [1432, 425], [1454, 425]
  ].map(([x, y], i) => ({ x, y, r: i % 3 === 0 ? 7 : 6, h: i % 3 === 0 ? 23 : 18, color: i % 4 === 0 ? '#d7a044' : '#e4e3dc' }));

  const boats = [
    { sea: true, offset: 0, speed: 15, type: 'cargo', color: '#b84d3b', y: 1345, size: 1.2 },
    { sea: true, offset: 900, speed: 12, type: 'cargo', color: '#2e6874', y: 1405, size: 1.05 },
    { sea: true, offset: 420, speed: 24, type: 'ferry', color: '#e6b34b', y: 1315, size: 0.8 },
    { sea: true, offset: 1450, speed: 17, type: 'sail', color: '#f3efe5', y: 1375, size: 0.65 }
  ];

  return {
    districtPads, buildings, trees, windSites, solarPanels, fields, cranes,
    preppedRoads, preppedRail, preppedRiver, vehicles, tractorPaths, peoplePaths, people,
    protestors, boats, serviceVehicles, tankSites,
    bridges: [{ x: 445, y: 488, angle: -0.25 }, { x: 505, y: 928, angle: 0.15 }],
    zoneShapes: ZONE_SHAPES
  };
}
