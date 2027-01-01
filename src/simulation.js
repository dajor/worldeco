import {
  createInitialFactions, computeFactionDeltas, applyFactionApproval, factionPoliticalPressure,
  evaluatePromisesAtRoundEnd, resolveElectionAtRoundEnd, electionEndReason
} from './factionsPolitics.js';

export const DIRECT_VARS = [0, 1, 4, 3];
export const MAX_ROUNDS = 12;

export const VARIABLES = [
  {
    id: 'sanierung', nr: 0, name: 'Sanierung', short: 'SAN', kind: 'direct', color: '#2f8f68',
    zoneIcon: 'nature', min: 0, max: 29, unit: 'Pkt.',
    subtitle: 'Umweltschutz, Recycling & Regeneration',
    description: 'Erneuerbare Energien, Recycling, Boden- und Gewässerschutz, saubere Produktionsverfahren und der Erhalt ökologischer Kreisläufe.',
    effectNote: 'Kleine Maßnahmen erzeugen anfangs zusätzlichen Aufwand. Erst ab mittlerer Stärke greifen Synergien und entlasten die Umwelt.',
    zones: [
      { min: 0, score: 0, label: 'Raubbau und Zerstörung' },
      { min: 4, score: 0, label: 'Kaum Schutzmaßnahmen' },
      { min: 8, score: 3, label: 'Notdürftige Maßnahmen' },
      { min: 13, score: 5, label: 'Vorwiegend Reparatur' },
      { min: 17, score: 6, label: 'Erste innovative Wege' },
      { min: 21, score: 10, label: 'Ökologische Erneuerung' },
      { min: 25, score: 10, label: 'Intakte Kreisläufe' }
    ]
  },
  {
    id: 'produktion', nr: 1, name: 'Produktion', short: 'PRD', kind: 'direct', color: '#d4832f',
    zoneIcon: 'industry', min: 0, max: 29, unit: 'Pkt.',
    subtitle: 'Industrie, Landwirtschaft & Dienstleistung',
    description: 'Wirtschaftliche Leistung, Industrie, Handwerk, Ernten, Handel und Dienstleistungen. Zu wenig schwächt die Versorgung, zu viel überfordert Markt und Umwelt.',
    effectNote: 'Produktion verstärkt sich anfangs selbst, bringt aber überproportionale Umweltbelastung. Auch Überproduktion ist gefährlich.',
    zones: [
      { min: 0, score: 0, label: 'Wirtschaft liegt danieder' },
      { min: 4, score: 3, label: 'Notdürftig' },
      { min: 6, score: 5, label: 'Geringe Leistung' },
      { min: 11, score: 10, label: 'Ausreichend & ausgewogen' },
      { min: 17, score: 5, label: 'Hoch, hoher Exportdruck' },
      { min: 23, score: 3, label: 'Extrem, Absatzprobleme' },
      { min: 26, score: 0, label: 'Überproduktion' }
    ]
  },
  {
    id: 'umweltbelastung', nr: 2, name: 'Umweltbelastung', short: 'UMW', kind: 'indirect', color: '#d65a45',
    zoneIcon: 'environment', min: 0, max: 29, unit: 'Pkt.',
    subtitle: 'Abgase, Abwasser, Lärm & Ressourcenverbrauch',
    description: 'Der Sammelpunkt ökologischer Belastungen: Luft, Wasser, Boden, Lärm, Abfall, Flächenverbrauch und Störung natürlicher Kreisläufe.',
    effectNote: 'Weniger ist besser. Natürliche Selbstreinigung funktioniert nur bis zu einem kritischen Schwellenwert. Spätfolgen treffen die Lebensqualität zeitverzögert.',
    zones: [
      { min: 0, score: 10, label: 'Intakte Ökosysteme' },
      { min: 7, score: 6, label: 'Geringe Belastung' },
      { min: 11, score: 5, label: 'Störende Belastung' },
      { min: 15, score: 5, label: 'Bedenklich' },
      { min: 19, score: 4, label: 'Alarmierend' },
      { min: 23, score: 3, label: 'Regulation bricht zusammen' },
      { min: 26, score: 0, label: 'Irreversible Schäden' }
    ]
  },
  {
    id: 'aufklaerung', nr: 3, name: 'Aufklärung', short: 'AUF', kind: 'direct', color: '#3c78b4',
    zoneIcon: 'education', min: 0, max: 29, unit: 'Pkt.',
    subtitle: 'Bildung, Wissen & gemeinsame Einsicht',
    description: 'Schulen, Hochschulen, Medienkompetenz, Gesundheitswissen, Umweltbewusstsein, Bürgerbeteiligung und verantwortliche Familienplanung.',
    effectNote: 'Wirkt langsam und mehrstufig: verändert Lebensqualität, Vermehrungsrate und mit Verzögerung auch Fachkräfte und Produktivität.',
    zones: [
      { min: 0, score: 0, label: 'Unwissen und Intoleranz' },
      { min: 5, score: 0, label: 'Desinteresse' },
      { min: 10, score: 3, label: 'Mäßiger Wissensstand' },
      { min: 16, score: 5, label: 'Erweitertes Wissen' },
      { min: 21, score: 6, label: 'Verständnis von Zusammenhängen' },
      { min: 26, score: 10, label: 'Kybernetisches Handeln' }
    ]
  },
  {
    id: 'lebensqualitaet', nr: 4, name: 'Lebensqualität', short: 'LEB', kind: 'direct', color: '#b58a2e',
    zoneIcon: 'quality', min: 0, max: 29, unit: 'Pkt.',
    subtitle: 'Gesundheit, Wohlstand & Sicherheit',
    description: 'Gesundheit, sinnvolle Arbeit, Wohnqualität, soziale Sicherheit, Bildung, Kultur, Freizeit und Naherholung im Alltag.',
    effectNote: 'Zentrale Scharniergröße: steuert politische Zustimmung, Vermehrungsrate, Motivation und damit die staatlichen Aktionspunkte.',
    zones: [
      { min: 0, score: 0, label: 'Not und Zusammenbruch' },
      { min: 6, score: 0, label: 'Miserabel' },
      { min: 10, score: 3, label: 'Sehr dürftig' },
      { min: 16, score: 5, label: 'Mittelmäßig' },
      { min: 21, score: 6, label: 'Gut' },
      { min: 24, score: 10, label: 'Hohes Wohlbefinden' }
    ]
  },
  {
    id: 'vermehrungsrate', nr: 5, name: 'Vermehrungsrate', short: 'VER', kind: 'indirect', color: '#8b6cb0',
    zoneIcon: 'population', min: 0, max: 29, unit: 'Index',
    subtitle: 'Geburten, Sterben & Wanderungsbilanz',
    description: 'Verdichteter Populationsindex: niedrige Werte bedeuten Schrumpfung, der Mittelbereich um 13 steht für Nullwachstum, hohe Werte für schnelles Wachstum.',
    effectNote: 'Nicht „mehr“ oder „weniger“ ist gut, sondern ein ausgewogenes Gleichgewicht. Wirkt direkt auf die Bevölkerung.',
    zones: [
      { min: 0, score: 0, label: 'Aussterbegefahr' },
      { min: 4, score: 3, label: 'Überalterung' },
      { min: 8, score: 5, label: 'Leicht rückläufig' },
      { min: 13, score: 10, label: 'Nullwachstum' },
      { min: 20, score: 5, label: 'Mäßiges Wachstum' },
      { min: 24, score: 3, label: 'Starkes Wachstum' },
      { min: 27, score: 0, label: 'Bevölkerungsexplosion' }
    ]
  },
  {
    id: 'bevoelkerung', nr: 6, name: 'Bevölkerung', short: 'BEV', kind: 'indirect', color: '#56747d',
    zoneIcon: 'people', min: 0, max: 48, unit: 'Pkt.',
    subtitle: 'Bevölkerungszahl, Dichte & Arbeitskräfte',
    description: 'Größe und Struktur der Bevölkerung. Mehr Menschen bedeuten mehr Arbeitskraft, aber auch höheren Bedarf an Wasser, Energie, Wohnraum und Nahrung.',
    effectNote: 'Wirkt über Dichte auf die Lebensqualität und beeinflusst die verfügbaren Aktionspunkte – solange die Versorgung mit dem Wachstum Schritt hält.',
    zones: [
      { min: 0, score: 0, label: 'Extreme Unterversorgung' },
      { min: 3, score: 3, label: 'Minimale Besiedlung' },
      { min: 7, score: 6, label: 'Geringe Dichte' },
      { min: 17, score: 10, label: 'Ausgewogene Dichte' },
      { min: 23, score: 6, label: 'Mittlere Dichte' },
      { min: 33, score: 5, label: 'Hohe Dichte' },
      { min: 41, score: 3, label: 'Dichtestress' },
      { min: 45, score: 0, label: 'Überlastung' }
    ]
  },
  {
    id: 'politik', nr: 7, name: 'Politik', short: 'POL', kind: 'indirect', color: '#334e68',
    zoneIcon: 'politics', min: -11, max: 37, unit: 'Pkt.',
    subtitle: 'Vertrauen, Legitimität & Handlungsfähigkeit',
    description: 'Ansehen und Autorität der Regierung. Politik entsteht vor allem aus der erlebten Lebensqualität und aus Erwartungen, die Menschen mit früher vergleichen.',
    effectNote: 'Negative Werte lähmen den Haushalt. Bei anhaltender Krisenstimmung oder einem Absturz unter −10 droht der Staatsstreich.',
    zones: [
      { min: -11, score: 0, label: 'Staatsstreich / Machtverlust' },
      { min: -9, score: 0, label: 'Drohender Staatsstreich' },
      { min: -4, score: 3, label: 'Starkes Misstrauen' },
      { min: 3, score: 5, label: 'Kaum Vertrauen' },
      { min: 8, score: 5, label: 'Wackelige Kompromisse' },
      { min: 16, score: 6, label: 'Stabile Mehrheit' },
      { min: 22, score: 10, label: 'Breite Zustimmung' }
    ]
  }
];

export const COUNTRIES = {
  kybernetien: {
    id: 'kybernetien', name: 'Kybernetien', type: 'Industrieland', role: 'Regierungschef:in',
    tagline: 'Hohe Produktion, alternde Infrastruktur, empfindliche Umweltbilanz.',
    description: 'Eine etablierte Industrienation mit leistungsfähigem Exportsektor, dichtem Verkehr und einem Verbrauchsmuster, das Natur und Lebensqualität unter Druck setzt.',
    color: '#2f6f73', accent: '#d4832f', seed: 4103,
    values: [1, 9, 13, 4, 9, 20, 23, 0], startAP: 12, baseAP: 4,
    aid: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 }, difficulty: 'Ausgewogen'
  },
  kybinnien: {
    id: 'kybinnien', name: 'Kybinnien', type: 'Schwellenland', role: 'Präsident:in',
    tagline: 'Dynamisches Wachstum zwischen Industrialisierung und Umweltdruck.',
    description: 'Ein Land im schnellen wirtschaftlichen Umbruch. Fabriken und Häfen expandieren, während Umweltbelastung und Wissensniveau mit dem gesellschaftlichen Wandel nicht mithalten.',
    color: '#b66b2c', accent: '#2f8f68', seed: 7721,
    values: [1, 9, 17, 2, 9, 20, 23, 0], startAP: 13, baseAP: 4,
    aid: { 1: 0, 2: 2, 3: 2, 4: 0, 5: 0, 6: 0 }, difficulty: 'Anspruchsvoll'
  },
  kyborien: {
    id: 'kyborien', name: 'Kyborien', type: 'Entwicklungsland', role: 'Berater:in der Stammesältesten',
    tagline: 'Knappes Wissen und Kapital bei schnellem Bevölkerungswachstum.',
    description: 'Ein überwiegend agrarisches Land mit wenig Industriekapital, geringer staatlicher Lebensqualität und hoher Demografie. Entwicklungshilfe gibt einen zeitlich begrenzten Startimpuls.',
    color: '#a6782e', accent: '#3c78b4', seed: 9931,
    values: [2, 3, 14, 2, 3, 24, 22, -1], startAP: 14, baseAP: 4,
    aid: { 1: 0, 2: 4, 3: 4, 4: 4, 5: 4, 6: 2 }, difficulty: 'Herausfordernd'
  }
};

const CURVE_POINTS = {
  sanEnv: [[0, 2], [1, 1], [3, 0], [6, -1], [10, -2], [15, -3], [20, -4], [24, -6], [29, -9]],
  sanSelf: [[0, 0], [19, 0], [21, -1], [23, -1], [24, -2], [26, -3], [28, -2], [29, -1]],
  prodSelf: [[0, 0], [5, 0], [6, 1], [21, 1], [22, 2], [27, 2], [28, 1], [29, 1]],
  prodEnv: [[0, 0], [4, 0], [5, 1], [9, 2], [13, 3], [16, 4], [18, 5], [20, 6], [22, 7], [23, 8], [24, 9], [25, 10], [26, 12], [27, 14], [28, 18], [29, 22]],
  envSelf: [[0, 0], [3, 0], [4, -1], [14, -1], [15, -2], [20, -2], [21, -3], [24, -3], [25, 0], [29, 0]],
  envLq: [[0, 2], [1, 2], [2, 1], [3, 0], [7, 0], [8, -1], [11, -2], [15, -3], [18, -4], [20, -5], [22, -6], [23, -7], [24, -8], [25, -10], [26, -12], [27, -14], [28, -18], [29, -25]],
  eduSelf: [[0, 0], [2, 0], [3, -1], [5, -1], [6, 0], [14, 0], [15, 1], [20, 1], [21, 2], [23, 2], [24, 1], [26, 1], [27, 0], [29, 0]],
  eduLq: [[0, -2], [5, -2], [6, -1], [9, -1], [10, 0], [11, 1], [13, 1], [14, 2], [17, 2], [18, 3], [21, 3], [22, 4], [24, 4], [25, 5], [29, 6]],
  eduRate: [[0, 2], [3, 1], [6, 0], [10, 0], [14, -1], [18, -2], [22, -3], [26, -4], [29, -5]],
  lqSelf: [[0, 0], [1, 0], [2, 1], [3, 1], [4, 0], [9, 0], [10, 1], [13, 1], [14, 2], [15, 1], [17, 0], [18, -1], [22, -2], [25, -2], [26, -1], [29, 0]],
  lqRate: [[0, -10], [1, -10], [2, -6], [3, -4], [4, -3], [5, -2], [6, -1], [7, -1], [8, 0], [9, 1], [10, 1], [13, 2], [14, 1], [20, 1], [21, 0], [29, 0]],
  lqPol: [[0, -8], [1, -8], [2, -6], [3, -4], [4, -2], [5, -2], [6, -1], [9, -1], [10, 0], [11, 1], [20, 1], [21, 2], [23, 2], [24, 3], [26, 3], [27, 4], [28, 4], [29, 5]],
  ratePop: [[0, -4], [2, -4], [3, -3], [5, -3], [6, -2], [9, -2], [10, -1], [15, -1], [16, 0], [17, 1], [21, 1], [22, 2], [25, 2], [26, 3], [29, 3]],
  popLq: [[0, 0], [15, 0], [16, -1], [25, -1], [26, -2], [31, -2], [32, -3], [35, -3], [36, -4], [38, -5], [40, -5], [41, -6], [42, -7], [44, -8], [45, -10], [48, -10]],
  popAp: [[0, 0], [9, 0], [10, 1], [16, 1], [17, 2], [25, 3], [32, 4], [39, 5], [44, 6], [48, 7]],
  polAp: [[-11, -6], [-10, -5], [-9, -2], [-8, -1], [-4, -1], [-3, 0], [18, 0], [19, 1], [32, 1], [33, 2], [37, 3]],
  prodAp: [[0, -4], [2, -3], [3, -2], [4, -1], [5, 0], [6, 2], [10, 3], [14, 4], [18, 5], [22, 7], [25, 9], [26, 10], [27, 6], [28, 0], [29, -4]],
  lqAp: [[0, -6], [1, -6], [2, -4], [3, -2], [4, 0], [5, 1], [9, 2], [17, 2], [18, 3], [23, 3], [24, 4], [28, 5], [29, 5]]
};

function interpolate(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    if (x <= x1) {
      const [x0, y0] = points[i - 1];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
    }
  }
  return points[points.length - 1][1];
}

export const LINKS = [
  { nr: 1, from: 0, to: 2, polarity: 'mixed', label: 'Sanierung verändert Umweltbelastung', short: 'Regeneration und Schadensminderung; niedrige Maßnahmen wirken anfangs als zusätzlicher Aufwand.', delay: 'teilweise 1 Runde', curve: s => interpolate(CURVE_POINTS.sanEnv, s) },
  { nr: 2, from: 0, to: 0, polarity: 'self', label: 'Sanierung – innerer Abnutzungseffekt', short: 'Hohe Umweltschutzbestände müssen gepflegt werden und verlieren ohne Pflege an Wirkung.', delay: 'sofort', curve: s => interpolate(CURVE_POINTS.sanSelf, s) },
  { nr: 3, from: 1, to: 1, polarity: 'self', label: 'Produktion – Selbstverstärkung', short: 'Skaleneffekte und Automatisierung lassen Produktion wachsen, bis Überkapazitäten greifen.', delay: 'sofort', curve: s => interpolate(CURVE_POINTS.prodSelf, s) },
  { nr: 4, from: 1, to: 2, polarity: 'negative', label: 'Produktion belastet Umwelt', short: 'Jede Steigerung der Produktion verbraucht Energie und Rohstoffe; die Belastung steigt überproportional.', delay: 'sofort, durch Sanierung gemildert', curve: s => interpolate(CURVE_POINTS.prodEnv, s) },
  { nr: 5, from: 2, to: 2, polarity: 'self', label: 'Umwelt – natürliche Selbstreinigung', short: 'Ökosysteme bauen Belastung ab, solange ihre Schwelle nicht überschritten ist.', delay: 'sofort', curve: s => interpolate(CURVE_POINTS.envSelf, s) },
  { nr: 6, from: 2, to: 4, polarity: 'negative', label: 'Umweltbelastung schmälert Lebensqualität', short: 'Lärm, Verschmutzung und Krankheiten wirken unmittelbar und mit gesundheitlicher Zeitverzögerung.', delay: '60 % sofort, 40 % in der Folgerunde', curve: s => interpolate(CURVE_POINTS.envLq, s) },
  { nr: 7, from: 3, to: 3, polarity: 'self', label: 'Aufklärung – kulturelle Eigendynamik', short: 'Geringe Bildung wehrt sich anfangs gegen Verunsicherung; später wächst die Bereitschaft zum Lernen.', delay: 'sofort', curve: s => interpolate(CURVE_POINTS.eduSelf, s) },
  { nr: 8, from: 3, to: 4, polarity: 'positive', label: 'Aufklärung stärkt Lebensqualität', short: 'Gesundheitswissen, Medienkompetenz und Teilhabe verbessern den Alltag.', delay: 'sofort', curve: s => interpolate(CURVE_POINTS.eduLq, s) },
  { nr: 9, from: 3, to: 5, polarity: 'nonlinear', label: 'Aufklärung verändert Vermehrungsrate', short: 'Informierte Familienplanung dämpft starkes Wachstum langfristig und stabilisiert das Bevölkerungsgleichgewicht.', delay: 'sofort + 2 Runden Nachwirkung', curve: s => interpolate(CURVE_POINTS.eduRate, s) },
  { nr: 10, from: 4, to: 4, polarity: 'self', label: 'Lebensqualität – innere Dynamik', short: 'Verbesserungspotenziale und Konsumerwartungen schwanken je nach Niveau.', delay: 'sofort', curve: s => interpolate(CURVE_POINTS.lqSelf, s) },
  { nr: 11, from: 4, to: 5, polarity: 'nonlinear', label: 'Lebensqualität prägt Vermehrungsrate', short: 'Sehr niedrige Lebensqualität erhöht Sterblichkeit; mittlerer Wohlstand fördert Familien; hoher Standard stabilisiert.', delay: 'sofort', curve: s => interpolate(CURVE_POINTS.lqRate, s) },
  { nr: 12, from: 4, to: 7, polarity: 'positive', label: 'Lebensqualität bestimmt Politik-Vertrauen', short: 'Niedrige Lebensqualität erzeugt schnell Empörung. Vertrauensgewinn verlangt dagegen dauerhaft hohe Lebensqualität.', delay: 'sofort', curve: s => interpolate(CURVE_POINTS.lqPol, s) },
  { nr: 13, from: 5, to: 6, polarity: 'positive', label: 'Vermehrungsrate verändert Bevölkerung', short: 'Geburten- und Wanderungsüberschuss verändert die Bevölkerungszahl, verstärkt durch die Ausgangsgröße.', delay: 'sofort', curve: s => interpolate(CURVE_POINTS.ratePop, s) },
  { nr: 14, from: 6, to: 4, polarity: 'negative', label: 'Bevölkerungsdichte drückt Lebensqualität', short: 'Oberhalb einer Schwelle steigen Ressourcenkonkurrenz, Wohnraumdruck und Dichtestress.', delay: 'sofort', curve: s => interpolate(CURVE_POINTS.popLq, s) },
  { nr: 15, from: 6, to: 8, polarity: 'budget', label: 'Bevölkerung trägt zum Haushalt bei', short: 'Arbeitskräfte und Steuerpotenzial liefern Aktionspunkte – nur solange die Produktion die Versorgung sichert.', delay: 'nächster Haushalt', curve: (s, v) => interpolate(CURVE_POINTS.popAp, s) * Math.min(1.15, Math.max(0.2, (v[1] / Math.max(5, s * 0.42)) * 0.85)) },
  { nr: 16, from: 7, to: 8, polarity: 'budget', label: 'Politik trägt zum Haushalt bei', short: 'Vertrauen ermöglicht unbequeme Reformen; Misstrauen blockiert Verwaltung und Beschlüsse.', delay: 'nächster Haushalt', curve: s => interpolate(CURVE_POINTS.polAp, s) },
  { nr: 17, from: 1, to: 8, polarity: 'budget', label: 'Produktion trägt zum Haushalt bei', short: 'Wirtschaftsleistung finanziert Handlungsspielraum, bricht aber bei Überproduktion ein.', delay: 'nächster Haushalt', curve: s => interpolate(CURVE_POINTS.prodAp, s) },
  { nr: 18, from: 4, to: 8, polarity: 'budget', label: 'Lebensqualität trägt zum Haushalt bei', short: 'Gesunde, motivierte und selbstbestimmte Menschen erweitern die Innovations- und Steuerkraft.', delay: 'nächster Haushalt', curve: s => interpolate(CURVE_POINTS.lqAp, s) }
];

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function getZone(index, value) {
  const zones = VARIABLES[index].zones;
  let result = zones[0];
  for (const zone of zones) {
    if (value >= zone.min) result = zone;
  }
  return result;
}

export function qualityOf(index, value) {
  return getZone(index, value).score / 10;
}

export function toneForValue(index, value) {
  const score = getZone(index, value).score;
  if (score >= 10) return 'good';
  if (score >= 6) return 'ok';
  if (score >= 5) return 'mid';
  if (score >= 3) return 'warn';
  return 'bad';
}

export function normalizeValue(index, value) {
  const v = VARIABLES[index];
  return clamp(((value - v.min) / (v.max - v.min)) * 100, 0, 100);
}

export function isIdealState(values) {
  return values[0] >= 17 && values[1] >= 10 && values[1] <= 16 && values[2] <= 10 &&
    values[3] >= 16 && values[4] >= 20 && values[5] >= 11 && values[5] <= 16 &&
    values[6] >= 14 && values[6] <= 26 && values[7] >= 16;
}

export const POLITICAL_SYSTEMS = {
  klassik: {
    id: 'klassik', name: 'Klassik', shortName: 'Klassik', alignment: 'Ecopolitische Ausgangslage',
    tagline: 'Die neutrale kybernetische Simulation nach dem Vester-Prinzip.',
    strengths: ['Ausgewogene Ausgangslage ohne Sonderregeln', 'Vier direkte Hebel, acht Bereiche'], tradeoffs: [],
    defaultTerrain: 'kybernetien', baseAP: 4, budgetCap: 34, startAP: null, immediateShare: 1, investEfficiency: 1
  },
  usa: {
    id: 'usa', name: 'USA', shortName: 'USA', alignment: 'Marktnah · Föderal · Wachstumsstark',
    tagline: 'Viel Geld, starke Konjunkturzyklen und schnelle wirtschaftliche Hebel.',
    strengths: ['Sehr hohes Start- und Folgebudget', 'Kreditlinie: sofort bis +36 AP auf Pump finanzierbar', 'Märkte verstärken Produktionsschübe stark'],
    tradeoffs: ['Schulden erzeugen laufende Zinslast im Haushalt', 'Stärkere politische Polarisierung', 'Deregulierung erhöht den Umweltdruck'],
    defaultTerrain: 'kybernetien', baseAP: 8, budgetCap: 34, startAP: 18, immediateShare: 1, investEfficiency: 1, maxDebt: 36,
    color: '#2f5f91', accent: '#d84b3f', badge: 'Viel Geld',
    specialSummary: 'Konjunkturpaket, Deregulierung & Steuerbonus, Kreditobergrenze und Schulden tilgen'
  },
  china: {
    id: 'china', name: 'China', shortName: 'China', alignment: 'Ein-Parteien-Führung · Zentral geplant · Schnell',
    tagline: 'Eine Partei entscheidet ohne Koalitionswartezeit und setzt Großpläne durch.',
    strengths: ['Hohe Planerträge: 3 Stufen Einsatz wirken wie 4', 'Hauptwirkungen greifen sofort statt über Jahre', 'Politische Stabilität puffert kurzfristige Unruhe'],
    tradeoffs: ['Schwächere Selbstreinigung und langsamere Fehlerkorrektur', 'Geringerer politischer Feedback-Impuls durch Lebensqualität', 'Risiko verdeckter Überhitzung und lokaler Schulden'],
    defaultTerrain: 'kybinnien', baseAP: 5, budgetCap: 24, startAP: 14, immediateShare: 1, investEfficiency: 1,
    color: '#c9382f', accent: '#f0c44d', badge: 'Schnelle Beschlüsse',
    specialSummary: 'Fünfjahresplan mit vier Schwerpunkten und Großprojekt im Sofortverfahren'
  },
  eu: {
    id: 'eu', name: 'Europa', shortName: 'Europa', alignment: 'Sozial-ökologisch · Konsensdemokratie · Ausgewogen',
    tagline: 'Ausgewogene Standards und sozialer Schutz – aber viele Akteure müssen mitreden.',
    strengths: ['Sozialstaat dämpft Stürze der Lebensqualität und Politik', 'Umweltstandards bremsen neuen Belastungsanstieg', 'Hohe anfängliche Bildungs- und Umweltwerte'],
    tradeoffs: ['Nur rund 45 % der Planänderungen wirken sofort', 'Rest läuft durch Konsensverfahren in die Folgerunde', 'Budgetobergrenze durch Kompromisskosten niedriger'],
    defaultTerrain: 'kybernetien', baseAP: 5, budgetCap: 21, startAP: 13, immediateShare: 0.45, investEfficiency: 1, safetyNet: 0.28,
    color: '#2b539e', accent: '#f0c444', badge: 'Ausgewogen, langsam',
    specialSummary: 'Sozial-ökologischer Pakt und Forschungsoffensive – mit optionalem Schnellverfahren gegen Aufpreis'
  }
};

export function getPoliticalSystem(systemId) {
  return POLITICAL_SYSTEMS[systemId] || POLITICAL_SYSTEMS.klassik;
}

const SYSTEM_VALUE_OFFSETS = {
  usa: { 1: 3, 2: 2, 3: 1, 4: 1, 7: 3 },
  china: { 0: 1, 1: 3, 2: 2, 3: 1, 7: 6 },
  eu: { 0: 5, 1: -1, 2: -4, 3: 4, 4: 3, 7: 7 }
};

export const CHINA_PLAN_FOCUSES = {
  industry: { id: 'industry', name: 'Industrielle Durchsetzung', summary: 'Produktion +4, Sanierung +1, Umweltlast +2 · danach 3 Jahre Produktionsimpuls', values: { 1: 4, 0: 1, 2: 2 }, modValues: { 1: 1 }, modLabel: 'Fünfjahresplan: Industrieausbau' },
  green: { id: 'green', name: 'Ökologische Mega-Projekte', summary: 'Sanierung +4, Umweltlast −3, Produktion +1 · danach 3 Jahre Sanierungsimpuls', values: { 0: 4, 2: -3, 1: 1 }, modValues: { 0: 1 }, modLabel: 'Fünfjahresplan: Grüne Infrastruktur' },
  tech: { id: 'tech', name: 'Technologie & Fachkräfte', summary: 'Aufklärung +4, Lebensqualität +1, Produktion +1 · später zusätzlicher Produktivitätsgewinn', values: { 3: 4, 4: 1, 1: 1 }, modValues: { 3: 1 }, modLabel: 'Fünfjahresplan: Bildung & Forschung' },
  welfare: { id: 'welfare', name: 'Versorgung & Stabilität', summary: 'Lebensqualität +4, Politik +2, Produktion +1 · danach 3 Jahre Sozialimpuls', values: { 4: 4, 7: 2, 1: 1 }, modValues: { 4: 1 }, modLabel: 'Fünfjahresplan: Lebensstandard' }
};

export const SPECIAL_ACTIONS = [
  {
    id: 'usStimulus', system: 'usa', icon: 'factory', tag: 'KONJUNKTUR', cost: 5, cooldown: 0, name: 'Konjunktur- und Infrastrukturpaket',
    description: 'Bundesmittel sofort in Bau und Wirtschaft: Produktion +3, Lebensqualität +2, dafür Umweltbelastung +2.',
    note: 'Wirkt sofort im laufenden Planungsjahr.'
  },
  {
    id: 'usDereg', system: 'usa', icon: 'chart', tag: 'MARKT', cost: 3, cooldown: 2, name: 'Deregulierung & Steuerentlastung',
    description: 'Produktion +3 und 3 Jahre lang +3 zusätzliche AP Steuerbonus. Umweltlast steigt und Aufklärung verliert 1 Punkt.',
    note: 'Nach zwei weiteren Jahren schlägt ein Teil der Umweltrechnung erneut durch (+2 Umweltbelastung).'
  },
  {
    id: 'cnPlan', system: 'china', icon: 'layers', tag: 'FÜNFJAHRESPLAN', cost: 4, cooldown: 3, needsFocus: true, name: 'Fünfjahresplan beschließen',
    description: 'Die Parteiführung setzt einen einheitlichen Schwerpunkt ohne lange Ausschusswege durch. Vier Ausrichtungen stehen zur Wahl.',
    note: 'Sofortiger starker Schub plus drei Jahre laufende Planwirkung.'
  },
  {
    id: 'cnMega', system: 'china', icon: 'target', tag: 'SOFORTVERFAHREN', cost: 5, cooldown: 1, needsLever: true, name: 'Großprojekt im Sofortverfahren',
    description: 'Ein direkt steuerbarer Bereich wird sofort um +6 Stufen angehoben – ohne Selbstabnutzung und ohne Startverzögerung.',
    note: 'Zusätzlich +1 Politik durch sichtbare Umsetzungsstärke.'
  },
  {
    id: 'euPact', system: 'eu', icon: 'heart', tag: 'SOZIAL-ÖKOLOGISCH', cost: 5, fastTrackCost: 2, cooldown: 1, consensus: true, name: 'Grüner und sozialer Pakt',
    description: 'Sanierung +3, Lebensqualität +2, Aufklärung +1 und Umweltlast −1 als abgestimmtes Reformpaket.',
    note: 'Im Standard-Konsens greifen 45 % sofort, 55 % im Folgejahr. Schnellverfahren kostet +2 AP extra und macht alles sofort.'
  },
  {
    id: 'euResearch', system: 'eu', icon: 'book', tag: 'FORSCHUNG & KLIMA', cost: 6, fastTrackCost: 2, cooldown: 3, consensus: true, name: 'Forschungs- und Klimaoffensive',
    description: 'Aufklärung +3, Sanierung +2 sofort bzw. im Konsens, später −2 Umweltbelastung und nach zwei Jahren +2 Produktivität.',
    note: 'Auch hier entscheidet der Schnellbeschluss-Aufpreis über sofortige oder verzögerte Wirkung.'
  }
];

export function getConsensusSplit(state, allocations = state.allocations) {
  const system = getPoliticalSystem(state.systemId);
  const share = system.immediateShare ?? 1;
  const now = { 0: 0, 1: 0, 3: 0, 4: 0 };
  const next = { 0: 0, 1: 0, 3: 0, 4: 0 };
  for (const key of DIRECT_VARS) {
    const amount = Math.round(Number(allocations[key] || 0));
    const current = share >= 1 ? amount : Math.round(amount * share);
    now[key] = current;
    next[key] = amount - current;
  }
  return { now, next };
}

export function borrowAP(state, amount = 5) {
  if (state.systemId !== 'usa') return state;
  const system = getPoliticalSystem('usa');
  const debt = state.debt || 0;
  const step = Math.min(amount, system.maxDebt - debt);
  if (step <= 0) return state;
  const next = structuredClone(state);
  next.debt = debt + step;
  next.ap += step;
  next.systemLog = next.systemLog || [];
  next.systemLog.unshift({ round: next.round, title: 'USA-Kreditlinie gezogen', detail: `+${step} AP sofort verfügbar; Staatschulden steigen auf ${next.debt}.`, changes: [] });
  return next;
}

export function repayDebt(state, amount = 5) {
  if (state.systemId !== 'usa' || (state.debt || 0) <= 0 || freeAP(state) <= 0) return state;
  const paid = Math.min(amount, freeAP(state), state.debt);
  const next = structuredClone(state);
  next.ap -= paid;
  next.debt -= paid;
  next.systemLog = next.systemLog || [];
  next.systemLog.unshift({ round: next.round, title: 'Schulden getilgt', detail: `${paid} AP verbraucht; Staatschulden sinken auf ${next.debt}.`, changes: [] });
  return next;
}

export function applySpecialAction(state, actionId, payload = {}) {
  const def = SPECIAL_ACTIONS.find(a => a.id === actionId);
  if (!def || def.system !== state.systemId) return state;
  const cost = def.cost + (payload.fastTrack && def.fastTrackCost ? def.fastTrackCost : 0);
  const cooldowns = state.cooldowns || {};
  if (state.status !== 'running' || freeAP(state) < cost || (cooldowns[actionId] || 0) > 0) return state;

  const next = structuredClone(state);
  next.cooldowns = next.cooldowns || {};
  next.consensusQueue = next.consensusQueue || [];
  next.systemLog = next.systemLog || [];
  next.ap -= cost;
  const system = getPoliticalSystem(next.systemId);
  const share = def.consensus && !payload.fastTrack ? (system.immediateShare ?? 1) : 1;

  let values = {};
  let title = def.name;
  let detail = def.description;

  if (actionId === 'usStimulus') {
    values = { 1: 3, 4: 2, 2: 2 };
  } else if (actionId === 'usDereg') {
    values = { 1: 3, 2: 2, 3: -1 };
    next.modifiers.push({ label: 'Steuerentlastung für Unternehmen', remaining: 3, apPerRound: 3 });
    next.delayedEffects.push({ dueRound: next.round + 2, target: 2, source: 1, amount: 2, label: 'Folgekosten der Deregulierung' });
  } else if (actionId === 'cnPlan') {
    const focus = CHINA_PLAN_FOCUSES[payload.focus] || CHINA_PLAN_FOCUSES.green;
    values = focus.values;
    title = `Fünfjahresplan: ${focus.name}`;
    detail = focus.summary;
    next.modifiers.push({ label: focus.modLabel, remaining: 3, values: focus.modValues });
    if (focus.id === 'tech') next.delayedEffects.push({ dueRound: next.round + 2, target: 1, source: 3, amount: 2, label: 'Technologischer Produktivitätsgewinn' });
  } else if (actionId === 'cnMega') {
    const lever = DIRECT_VARS.includes(Number(payload.lever)) ? Number(payload.lever) : 0;
    values = { [lever]: 6, 7: 1 };
    title = `Großprojekt: ${VARIABLES[lever].name}`;
    detail = `Sofortbau beschleunigt ${VARIABLES[lever].name} ohne Ausschusswartezeit um +6 Stufen.`;
  } else if (actionId === 'euPact') {
    values = { 0: 3, 4: 2, 3: 1, 2: -1 };
  } else if (actionId === 'euResearch') {
    values = { 3: 3, 0: 2 };
    next.delayedEffects.push({ dueRound: next.round + 1, target: 2, source: 0, amount: -2, label: 'Klimaneutrale Forschungstechnologien' });
    next.delayedEffects.push({ dueRound: next.round + 2, target: 1, source: 3, amount: 2, label: 'Produktivität aus europäischer Forschung' });
  }

  const applied = [];
  const queued = [];
  for (const [keyStr, delta] of Object.entries(values)) {
    const key = Number(keyStr);
    const nowDelta = share < 1 ? Math.round(delta * share) : delta;
    const laterDelta = delta - nowDelta;
    const prev = next.values[key];
    next.values[key] = clamp(prev + nowDelta, VARIABLES[key].min, VARIABLES[key].max);
    applied.push({ target: key, delta: next.values[key] - prev });
    if (laterDelta !== 0) {
      const item = { target: key, amount: laterDelta, dueRound: next.round + 1, label: `Konsenspaket aus Vorjahr (${title})` };
      next.consensusQueue.push(item);
      queued.push(item);
    }
  }

  if (queued.length) detail += ` Aktuell ${queued.reduce((s, q) => s + Math.abs(q.amount), 0)} Stufen in der nächsten Runde im Konsens wirksam.`;
  next.cooldowns[actionId] = def.cooldown;
  next.lastSystemAction = { id: actionId, title, detail, cost, applied, queued: queued.length, fastTrack: Boolean(payload.fastTrack) };
  next.systemLog.unshift({ round: next.round, title, detail, cost, changes: applied });
  return next;
}

export function spentAP(allocations) {
  return DIRECT_VARS.reduce((sum, key) => sum + Math.abs(Number(allocations[key] || 0)), 0);
}

export function createInitialState(countryId = 'kybernetien', options = {}) {
  const country = COUNTRIES[countryId] || COUNTRIES.kybernetien;
  const system = getPoliticalSystem(options.systemId || 'klassik');
  const values = [...country.values];
  const offsets = SYSTEM_VALUE_OFFSETS[system.id] || {};
  for (const [keyStr, delta] of Object.entries(offsets)) {
    const key = Number(keyStr);
    values[key] = clamp(values[key] + delta, VARIABLES[key].min, VARIABLES[key].max);
  }
  const startAP = system.startAP ?? country.startAP;
  return {
    version: 2,
    systemId: system.id,
    countryId: country.id,
    round: 1,
    completedRounds: 0,
    maxRounds: country.maxRounds || MAX_ROUNDS,
    status: 'running',
    endReason: null,
    endVariable: null,
    paradiseStreak: 0,
    paradiseAcknowledged: false,
    crisisRounds: 0,
    values,
    ap: startAP,
    nextAP: startAP,
    debt: 0,
    cooldowns: {},
    consensusQueue: [],
    lastConsensus: { now: { 0: 0, 1: 0, 3: 0, 4: 0 }, next: { 0: 0, 1: 0, 3: 0, 4: 0 }, applied: [] },
    systemLog: [],
    lastSystemAction: null,
    allocations: { 0: 0, 1: 0, 3: 0, 4: 0 },
    delayedEffects: [],
    modifiers: [],
    pendingEvent: null,
    seenEvents: [],
    lastEventRound: 0,
    budgetBreakdown: [],
    lastTrace: [],
    lastDeltas: [0, 0, 0, 0, 0, 0, 0, 0],
    investmentsBoost: { 0: 0, 1: 0, 3: 0, 4: 0 },
    eventLog: [],
    history: [{ round: 0, values: [...values], ap: startAP, nextAP: startAP, allocations: { 0: 0, 1: 0, 3: 0, 4: 0 } }],
    balanceScore: 0,
    totalScore: 0,
    factions: createInitialFactions(country.id, system.id),
    factionDeltas: { industry: 0, environment: 0, labor: 0, families: 0, state: 0 },
    promises: [],
    promiseHistory: [],
    lastPromiseResults: [],
    electionBonus: 0,
    electionHistory: [],
    lastCampaignRound: 0,
    lastElectionResult: null,
    endKind: null,
    options: {
      dynamicEvents: options.dynamicEvents !== false,
      coupRisk: options.coupRisk !== false,
      tutorial: options.tutorial !== false,
      elections: options.elections !== false
    },
    rngState: (Number.isFinite(Number(options.seed)) ? (Number(options.seed) >>> 0) : ((country.seed ^ (system.id.length * 2654435761)) >>> 0)) || 12345
  };
}

export function adjustAllocation(state, varIndex, amount) {
  if (!DIRECT_VARS.includes(varIndex)) return state;
  const current = Number(state.allocations[varIndex] || 0);
  const next = current + amount;
  const minAlloc = varIndex === 1 ? -state.values[varIndex] : 0;
  const maxAlloc = VARIABLES[varIndex].max - state.values[varIndex];
  const nextClamped = clamp(next, minAlloc, maxAlloc);
  const actualDelta = nextClamped - current;
  if (actualDelta === 0) return state;
  const proposed = { ...state.allocations, [varIndex]: nextClamped };
  const oldSpent = spentAP(state.allocations);
  let guard = 0;
  while (spentAP(proposed) > state.ap && proposed[varIndex] !== current && guard++ < 64) {
    proposed[varIndex] += proposed[varIndex] > current ? -1 : 1;
  }
  if (spentAP(proposed) > state.ap || proposed[varIndex] === current) return state;
  return { ...state, allocations: proposed };
}

export function freeAP(state) {
  return Math.max(0, state.ap - spentAP(state.allocations || {}));
}

export function clearAllocations(state) {
  return { ...state, allocations: { 0: 0, 1: 0, 3: 0, 4: 0 } };
}

function nextRandom(state) {
  state.rngState = (Math.imul(state.rngState, 1664525) + 1013904223) >>> 0;
  return state.rngState / 4294967296;
}

export function computeBudget(state, v, spent) {
  const country = COUNTRIES[state.countryId];
  const system = getPoliticalSystem(state.systemId);
  const carry = Math.max(0, state.ap - spent);
  const popRaw = interpolate(CURVE_POINTS.popAp, v[6]);
  const supplyRatio = v[1] / Math.max(5, v[6] * 0.42);
  const supplyFactor = clamp(supplyRatio * 0.85, 0.2, 1.15);
  const pop = Math.round(popRaw * supplyFactor);
  const pol = Math.round(interpolate(CURVE_POINTS.polAp, v[7]));
  const prod = Math.round(interpolate(CURVE_POINTS.prodAp, v[1]) * (system.id === 'usa' ? 1.18 : 1));
  const lq = Math.round(interpolate(CURVE_POINTS.lqAp, v[4]));
  const aid = country.aid[state.round] || 0;
  const modifierAP = state.modifiers.reduce((sum, m) => sum + (m.apPerRound || 0), 0);
  const interest = system.id === 'usa' && (state.debt || 0) > 0 ? -Math.ceil(state.debt / 5) : 0;
  const items = [
    { label: system.id === 'klassik' ? 'Grundhaushalt' : `${system.name}: Grundhaushalt`, value: system.baseAP },
    { label: 'Restpunkte aus Vorjahr', value: carry },
    { label: 'Produktionskraft', value: prod },
    { label: 'Politisches Vertrauen', value: pol },
    { label: 'Bevölkerung (versorgungsbereinigt)', value: pop },
    { label: 'Lebensqualität & Kreativität', value: lq }
  ];
  if (aid) items.push({ label: 'Entwicklungshilfe', value: aid });
  if (modifierAP) items.push({ label: 'Laufende Programme & Ereignisse', value: modifierAP });
  if (interest) items.push({ label: 'Zinslast auf Staatschulden', value: interest });
  const total = clamp(items.reduce((sum, item) => sum + item.value, 0), 1, system.budgetCap || 34);
  return { total, items };
}

export function simulateRound(inputState, allocationsInput) {
  const state = structuredClone(inputState);
  const system = getPoliticalSystem(state.systemId);
  state.consensusQueue = Array.isArray(state.consensusQueue) ? state.consensusQueue : [];
  state.cooldowns = state.cooldowns || {};
  state.debt = Number(state.debt || 0);
  state.factions = state.factions || createInitialFactions(state.countryId, state.systemId);
  state.promises = Array.isArray(state.promises) ? state.promises : [];
  state.lastPromiseResults = [];
  state.lastElectionResult = null;
  state.endKind = null;
  const allocations = {};
  let budgetLeft = state.ap;
  for (const key of DIRECT_VARS) {
    const wanted = Math.round(Number(allocationsInput[key] || 0));
    const minAlloc = key === 1 ? -(state.values[key] - VARIABLES[key].min) : 0;
    const bounded = clamp(wanted, minAlloc, VARIABLES[key].max - state.values[key]);
    const allowed = bounded >= 0 ? Math.min(bounded, budgetLeft) : (Math.abs(bounded) <= budgetLeft ? bounded : 0);
    allocations[key] = allowed;
    budgetLeft -= Math.abs(allowed);
  }

  const before = [...state.values];
  const v = [...state.values];
  const trace = [];
  const delayedNow = [];

  const consensusApplied = [];
  const consensusRemaining = [];
  for (const item of state.consensusQueue) {
    if (item.dueRound <= state.round) {
      const key = Number(item.target);
      const prev = v[key];
      v[key] = clamp(v[key] + Math.round(item.amount), VARIABLES[key].min, VARIABLES[key].max);
      const change = { target: key, delta: v[key] - prev };
      consensusApplied.push(change);
      trace.push({ order: -2, type: 'consensus', from: key, to: key, delta: change.delta, before: prev, after: v[key], label: item.label || 'Konsensbeschluss aus Vorjahr' });
    } else consensusRemaining.push(item);
  }

  const consensusQueued = [];
  const consensusNow = { 0: 0, 1: 0, 3: 0, 4: 0 };
  const consensusNext = { 0: 0, 1: 0, 3: 0, 4: 0 };
  for (const key of DIRECT_VARS) {
    const allocation = allocations[key];
    const nowAlloc = system.immediateShare < 1 ? Math.round(allocation * system.immediateShare) : allocation;
    const laterAlloc = allocation - nowAlloc;
    consensusNow[key] = nowAlloc;
    consensusNext[key] = laterAlloc;
    if (laterAlloc !== 0) {
      consensusQueued.push({ target: key, amount: laterAlloc, dueRound: state.round + 1, label: `Konsensbeschluss: ${VARIABLES[key].name}` });
      consensusRemaining.push({ target: key, amount: laterAlloc, dueRound: state.round + 1, label: `Konsensbeschluss: ${VARIABLES[key].name}` });
    }
    let delta = nowAlloc;
    if (system.id === 'china' && delta !== 0) {
      const bonus = Math.trunc(Math.abs(delta) / 3);
      delta += Math.sign(delta) * bonus;
    }
    if (delta !== 0) {
      const prev = v[key];
      v[key] = clamp(v[key] + delta, VARIABLES[key].min, VARIABLES[key].max);
      trace.push({ order: 0, type: 'invest', from: key, to: key, delta: v[key] - prev, before: prev, after: v[key], label: system.id === 'china' && delta !== nowAlloc ? `Planerträge: ${VARIABLES[key].name}` : nowAlloc !== allocation ? `Sofortteil (Konsens): ${VARIABLES[key].name}` : `${allocation > 0 ? 'Investition' : 'Rückbau'}: ${VARIABLES[key].name}` });
    }
  }
  state.consensusQueue = consensusRemaining;
  state.lastConsensus = { now: consensusNow, next: consensusNext, applied: consensusApplied };

  const remainingDelayed = [];
  for (const effect of state.delayedEffects) {
    if (effect.dueRound <= state.round) {
      const target = effect.target;
      const prev = v[target];
      const amount = Math.round(effect.amount);
      v[target] = clamp(v[target] + amount, VARIABLES[target].min, VARIABLES[target].max);
      delayedNow.push({ label: effect.label, target, amount });
      trace.push({ order: -1, type: 'delay', from: effect.source ?? target, to: target, delta: v[target] - prev, before: prev, after: v[target], label: effect.label });
    } else {
      remainingDelayed.push(effect);
    }
  }
  state.delayedEffects = remainingDelayed;

  const keptModifiers = [];
  for (const modifier of state.modifiers) {
    if (modifier.values) {
      for (const [keyStr, amount] of Object.entries(modifier.values)) {
        const key = Number(keyStr);
        const prev = v[key];
        v[key] = clamp(v[key] + amount, VARIABLES[key].min, VARIABLES[key].max);
        if (v[key] !== prev) trace.push({ order: -1, type: 'event', from: key, to: key, delta: v[key] - prev, before: prev, after: v[key], label: modifier.label });
      }
    }
    modifier.remaining -= 1;
    if (modifier.remaining > 0) keptModifiers.push(modifier);
  }
  state.modifiers = keptModifiers;

  const facPressure = factionPoliticalPressure(state.factions);
  if (facPressure !== 0) {
    const prevPol = v[7];
    v[7] = clamp(v[7] + facPressure, VARIABLES[7].min, VARIABLES[7].max);
    if (v[7] !== prevPol) trace.push({ order: -3, type: 'faction', from: 7, to: 7, delta: v[7] - prevPol, before: prevPol, after: v[7], label: 'Zustimmung der Interessengruppen' });
  }

  const pushStep = (linkNr, from, to, amount, label, type = 'causal') => {
    let scaled = amount;
    if (system.id === 'usa') {
      if (linkNr === 12) scaled *= 1.3;
      if (linkNr === 3 && scaled > 0) scaled *= 1.25;
      if (linkNr === 4 && scaled > 0) scaled *= 1.12;
    } else if (system.id === 'china') {
      if (linkNr === 12 && scaled < 0) scaled *= 0.42;
      if (linkNr === 5 && scaled < 0) scaled *= 0.52;
    } else if (system.id === 'eu') {
      if ((to === 4 || to === 7) && scaled < 0) scaled *= (1 - (system.safetyNet || 0.28));
      if (to === 2 && scaled > 0) scaled *= 0.86;
      if ((linkNr === 2 || linkNr === 7) && scaled < 0) scaled *= 0.55;
    }
    const prev = v[to];
    v[to] = clamp(v[to] + Math.round(scaled), VARIABLES[to].min, VARIABLES[to].max);
    trace.push({ order: linkNr, type, from, to, delta: v[to] - prev, before: prev, after: v[to], label });
  };

  for (const link of LINKS.slice(0, 14)) {
    const raw = link.curve(v[link.from], v, state);
    if (link.nr === 1) {
      const totalRounded = Math.round(raw);
      const now = Math.round(raw * (system.id === 'china' ? 0.94 : 0.78));
      const later = totalRounded - now;
      pushStep(link.nr, link.from, link.to, now, link.short);
      if (later !== 0) {
        state.delayedEffects.push({
          dueRound: state.round + 1,
          target: 2,
          source: 0,
          amount: later,
          label: 'Nachwirkung ökologischer Kreisläufe'
        });
      }
    } else if (link.nr === 6) {
      const totalRounded = Math.round(raw);
      const nowAmount = Math.round(raw * (system.id === 'china' ? 0.88 : 0.6));
      const later = totalRounded - nowAmount;
      pushStep(link.nr, link.from, link.to, nowAmount, link.short);
      if (later !== 0) {
        state.delayedEffects.push({ dueRound: state.round + 1, target: 4, source: 2, amount: later, label: 'Gesundheitliche Spätfolgen der Umweltbelastung' });
      }
    } else if (link.nr === 9) {
      const equilibriumDamping = clamp(Math.abs(v[5] - 13) / 9, 0.06, 1.25);
      const totalRounded = Math.round(raw * equilibriumDamping);
      const nowAmount = Math.round(raw * equilibriumDamping * (system.id === 'china' ? 0.92 : 0.85));
      const later = totalRounded - nowAmount;
      pushStep(link.nr, link.from, link.to, nowAmount, link.short);
      if (later !== 0) {
        state.delayedEffects.push({ dueRound: state.round + 2, target: 5, source: 3, amount: later, label: 'Verzögerte Wirkung von Aufklärung auf Familienplanung' });
      }
    } else if (link.nr === 11) {
      const educationBrake = clamp(1.2 - v[3] / 32, 0.25, 1.2);
      const demographicInertia = (13 - v[5]) * 0.2;
      pushStep(link.nr, link.from, link.to, raw * educationBrake + demographicInertia, link.short);
    } else if (link.nr === 13) {
      const factor = 0.75 + v[6] / 95;
      pushStep(link.nr, link.from, link.to, link.curve(v[5], v) * factor * 1.35, link.short);
    } else {
      pushStep(link.nr, link.from, link.to, raw, link.short);
    }

    if (link.nr === 9 && v[3] >= 16) {
      state.delayedEffects.push({
        dueRound: state.round + 2,
        target: 1,
        source: 3,
        amount: v[3] >= 22 ? 2 : 1,
        label: 'Bildungseffekt: Fachkräfte und Produktivität'
      });
    }
  }

  if (allocations[0] >= 3) {
    state.delayedEffects.push({ dueRound: state.round + 2, target: 2, source: 0, amount: -1, label: 'Langfristiger Sanierungseffekt aus Kreislaufinvestition' });
  }
  if (allocations[4] >= 2) {
    state.delayedEffects.push({ dueRound: state.round + 2, target: 4, source: 4, amount: 1, label: 'Langfristiger Gesundheits- und Sozialeffekt' });
  }

  if (system.id === 'usa' && state.debt >= 28) {
    const prev = v[7];
    v[7] = clamp(v[7] - 1, VARIABLES[7].min, VARIABLES[7].max);
    if (v[7] !== prev) trace.push({ order: -1, type: 'event', from: 7, to: 7, delta: v[7] - prev, before: prev, after: v[7], label: 'Haushaltsstreit um hohe Staatschulden' });
  }
  for (const key of Object.keys(state.cooldowns)) state.cooldowns[key] = Math.max(0, Number(state.cooldowns[key]) - 1);

  state.completedRounds = state.round;
  const facDeltas = computeFactionDeltas(before, v, state.lastConsensus?.now || allocations);
  state.factions = applyFactionApproval(state.factions, facDeltas);
  state.factionDeltas = facDeltas;
  state.factions = evaluatePromisesAtRoundEnd(state, v, state.factions, trace, clamp);

  const election = state.options.elections === false ? { resolved: false } : resolveElectionAtRoundEnd(state, v);
  let electionWonAtEnd = null;
  if (election.resolved) {
    const prevPol = v[7];
    if (election.won) v[7] = clamp(v[7] + 2, VARIABLES[7].min, VARIABLES[7].max);
    trace.push({ order: -5, type: 'election', from: 7, to: 7, delta: v[7] - prevPol, before: prevPol, after: v[7], label: election.kind === 'plenum' ? (election.won ? `Parteitag bestätigt Kurs (${election.support} %)` : `Parteitag verweigert Vertrauen (${election.support} %)`) : (election.won ? `Wahlsieg bestätigt Regierung (${election.support} %)` : `Wahl verloren (${election.support} %)`) });
    state.lastElectionResult = election;
    electionWonAtEnd = election.won;
  }

  const spent = spentAP(allocations);
  const budget = computeBudget(state, v, spent);
  const apBefore = state.ap;
  state.values = v;
  state.nextAP = budget.total;
  state.ap = budget.total;
  state.allocations = { 0: 0, 1: 0, 3: 0, 4: 0 };
  state.lastTrace = trace;
  state.lastDeltas = v.map((value, i) => value - before[i]);
  state.budgetBreakdown = budget.items;

  const avgQuality = v.reduce((sum, value, i) => sum + qualityOf(i, value), 0) / 8;
  const volatility = state.lastDeltas.reduce((sum, d) => sum + Math.abs(d), 0);
  const roundScore = Math.round(avgQuality * 100 - volatility * 0.7 + state.ap * 0.35);
  state.balanceScore = Math.max(0, roundScore);
  state.totalScore += state.balanceScore;

  const ideal = isIdealState(v);
  state.paradiseStreak = ideal ? state.paradiseStreak + 1 : 0;

  const inCrisis = v[7] <= -5 || v[4] <= 5 || v[2] >= 25;
  state.crisisRounds = inCrisis ? state.crisisRounds + 1 : 0;

  if (state.options.coupRisk && v[7] <= -10) {
    state.status = 'coup';
    state.endReason = 'Das politische Vertrauen ist vollständig kollabiert. Sicherheitsapparat und Verwaltung verweigern der Regierung die Gefolgschaft.';
    state.endVariable = 7;
  } else if (state.options.coupRisk && state.crisisRounds >= 2 && v[7] <= -6) {
    state.status = 'coup';
    state.endReason = 'Über zwei Haushaltsjahre hinweg eskalierte eine Krisenlage ohne politische Handlungsfähigkeit. Proteste und Machtvakuum führten zum Staatsstreich.';
    state.endVariable = v[4] <= 5 ? 4 : 7;
  } else if (v[4] <= 0 || v[6] <= 2 || v[2] >= 29) {
    state.status = 'collapse';
    state.endVariable = v[4] <= 0 ? 4 : v[2] >= 29 ? 2 : 6;
    state.endReason = `Der Bereich „${VARIABLES[state.endVariable].name}“ hat seine Belastbarkeitsgrenze erreicht. Der Verwaltungsstaat verliert die Kontrolle über das System.`;
  } else if (electionWonAtEnd === false && state.completedRounds < state.maxRounds && state.options.coupRisk) {
    state.status = 'coup';
    state.endKind = 'election';
    state.endReason = electionEndReason(system.id, state.completedRounds, state.lastElectionResult.support, false, state.maxRounds);
    state.endVariable = 7;
  } else if (state.paradiseStreak >= 2 && state.completedRounds >= 4 && !state.paradiseAcknowledged) {
    state.status = 'paradise';
    state.endReason = 'Alle acht Lebensbereiche befinden sich gleichzeitig im Zielbereich und stabilisieren sich gegenseitig.';
  } else if (state.completedRounds >= state.maxRounds) {
    state.status = 'finished';
    if (state.lastElectionResult) {
      state.endKind = 'election';
      state.endReason = electionEndReason(system.id, state.completedRounds, state.lastElectionResult.support, state.lastElectionResult.won, state.maxRounds) + (ideal ? ' Das Land erreicht zudem den kybernetischen Zielzustand.' : '');
    } else {
      state.endReason = ideal ? 'Zwölf Jahre Regierungszeit: Das Land erreicht am Ende den kybernetischen Zielzustand.' : 'Zwölf Jahre Regierungszeit abgeschlossen. Ihre Bilanz zeigt, wie stabil Ihr Kurs über die gesamte Amtszeit blieb.';
    }
  } else {
    state.status = 'running';
    state.round += 1;
  }

  if (state.options.dynamicEvents && state.status === 'running' && state.round > 1) {
    const candidate = pickDynamicEvent(state);
    if (candidate) state.pendingEvent = candidate.id;
  }

  state.history.push({
    round: state.completedRounds,
    values: [...v],
    ap: apBefore - spent,
    nextAP: state.ap,
    allocations: { ...allocations },
    deltas: [...state.lastDeltas],
    budget: budget.items,
    delayedCount: delayedNow.length
  });

  return { state, trace, budget, before, after: [...v], delayedNow, spent };
}

export function continueAfterParadise(state) {
  const next = structuredClone(state);
  if (next.status !== 'paradise') return next;
  next.paradiseAcknowledged = true;
  next.paradiseStreak = 0;
  next.status = 'running';
  if (next.completedRounds >= next.maxRounds) {
    next.status = 'finished';
  } else {
    next.round = Math.max(next.round, next.completedRounds + 1);
  }
  if (next.options.dynamicEvents && !next.pendingEvent) {
    const candidate = pickDynamicEvent(next);
    if (candidate) next.pendingEvent = candidate.id;
  }
  return next;
}

export const EVENTS = [
  {
    id: 'hitzesommer', tag: 'KLIMA', tone: 'warn', title: 'Extremer Hitzesommer',
    text: 'Mehrere Hitzewellen treffen das Land. Flüsse führen wenig Wasser, landwirtschaftliche Erträge sinken und die Städte überhitzen.',
    condition: state => state.values[2] >= 11,
    choices: [
      { label: 'Notfall-Hitzeschutz und Bewässerung', cost: 3, note: 'Sofortige Schutzmaßnahmen schonen die Bevölkerung.', values: { 4: 2, 2: -1 }, delayed: [{ dueRoundOffset: 2, target: 1, source: 4, amount: -1, label: 'Ertragsausfälle des Hitzesommers' }] },
      { label: 'Hitzeplanung dem Markt überlassen', cost: 0, note: 'Spart Aktionspunkte, verschärft aber Krankheit und Ernteausfall.', values: { 4: -2, 1: -1, 2: 1 } }
    ]
  },
  {
    id: 'exportboom', tag: 'WIRTSCHAFT', tone: 'good', title: 'Unerwarteter Weltmarkt-Boom',
    text: 'Ausländische Abnehmer fragen mehr Maschinen und Güter an. Die Industrie könnte ihre Kapazitäten auslasten – auf Kosten weiterer Ressourcen.',
    condition: state => state.values[1] >= 7,
    choices: [
      { label: 'Kontrolliert mitziehen', cost: 0, note: 'Mehr Produktion und Steuern, aber höherer Umweltdruck.', values: { 1: 2, 2: 1 }, apDelta: 2 },
      { label: 'Nachfrage für Modernisierung nutzen', cost: 2, note: 'Investiert den Aufschwung direkt in sauberere Technik.', values: { 0: 2, 1: 1, 2: 1 } }
    ]
  },
  {
    id: 'korruption', tag: 'POLITIK', tone: 'bad', title: 'Vergabeskandal im Ministerium',
    text: 'Medien decken zweifelhafte Vergaben auf. Die Opposition fordert Rücktritte und die Bevölkerung beobachtet jeden Schritt.',
    condition: state => state.values[7] < 12,
    choices: [
      { label: 'Unabhängige Aufklärung und Transparenz', cost: 2, note: 'Kostet politisches Kapital kurzfristig, stärkt aber Vertrauen und Aufklärung.', values: { 3: 2, 7: 3, 4: -1 } },
      { label: 'Fall kleinreden', cost: 0, note: 'Vermeidet sofortige Kosten, untergräbt aber das Vertrauen.', values: { 7: -4, 3: -1 } }
    ]
  },
  {
    id: 'recycling-tech', tag: 'INNOVATION', tone: 'good', title: 'Durchbruch bei Materialkreisläufen',
    text: 'Forscherinnen und Ingenieure präsentieren ein neues Recyclingverfahren, das Rohstoffe deutlich effizienter nutzt.',
    condition: state => state.values[3] >= 4,
    choices: [
      { label: 'Flächendeckend pilotieren', cost: 3, note: 'Sanierung und Produktivität profitieren verzögert.', values: { 0: 2 }, delayed: [{ dueRoundOffset: 1, target: 2, source: 0, amount: -2, label: 'Wirkung neuer Kreislauftechnik' }] },
      { label: 'Nur Forschung fördern', cost: 1, note: 'Kleiner Impuls für Aufklärung und künftige Umwelttechnik.', values: { 3: 1 }, delayed: [{ dueRoundOffset: 2, target: 0, source: 3, amount: 1, label: 'Forschungsimpuls in Sanierung' }] }
    ]
  },
  {
    id: 'buergerinitiative', tag: 'GESELLSCHAFT', tone: 'mid', title: 'Bürgerinitiativen fordern Mitbestimmung',
    text: 'Initiativen für saubere Luft, Radwege und bezahlbaren Wohnraum sammeln Tausende Unterschriften.',
    condition: () => true,
    choices: [
      { label: 'Beteiligung institutionell öffnen', cost: 1, note: 'Stärkt Aufklärung und Politikvertrauen.', values: { 3: 2, 7: 2 } },
      { label: 'Forderungen vorerst ignorieren', cost: 0, note: 'Keine Kosten, aber Verärgerung in der Bevölkerung.', values: { 7: -2, 4: -1 } }
    ]
  },
  {
    id: 'fachkraefte', tag: 'ARBEITSMARKT', tone: 'warn', title: 'Fachkräftemangel bremst Betriebe',
    text: 'Handwerk, Pflege und Technik melden offene Stellen. Unternehmen warnen vor Lieferengpässen.',
    condition: state => state.values[1] >= 9,
    choices: [
      { label: 'Ausbildung und Weiterbildung beschleunigen', cost: 3, note: 'Nach zwei Jahren verstärken Fachkräfte die Produktion.', values: { 3: 2, 4: 1 }, delayed: [{ dueRoundOffset: 2, target: 1, source: 3, amount: 2, label: 'Neue Fachkräfte aus Aus- und Weiterbildung' }] },
      { label: 'Kurzarbeitszeit anordnen', cost: 1, note: 'Schont Unternehmen, kostet aber Produktionsniveau.', values: { 1: -2, 4: 1 } }
    ]
  },
  {
    id: 'hochwasser', tag: 'KATASTROPHE', tone: 'bad', title: 'Starkregen und Flusshochwasser',
    text: 'Mehrere Flüsse treten über die Ufer. Versiegelte Flächen und überforderte Abwasseranlagen verschärfen die Schäden.',
    condition: state => state.values[2] >= 8 || state.values[0] < 8,
    choices: [
      { label: 'Soforthilfe und Renaturierung', cost: 3, note: 'Baut Schäden ab und verbessert langfristig Wasserrückhalt.', values: { 4: 1, 0: 2, 2: -1 } },
      { label: 'Nur akute Schäden reparieren', cost: 1, note: 'Begrenzt Schäden, lässt Verwundbarkeit bestehen.', values: { 4: -1, 1: -1 }, delayed: [{ dueRoundOffset: 1, target: 2, source: 2, amount: 2, label: 'Abwasser- und Bodenschäden nach dem Hochwasser' }] }
    ]
  },
  {
    id: 'medien-debatte', tag: 'WISSEN', tone: 'mid', title: 'Öffentliche Debatte über Lebensstile',
    text: 'Eine große Medienkampagne macht Gesundheit, Konsum und Ressourcenverbrauch zum Gesprächsthema.',
    condition: () => true,
    choices: [
      { label: 'Sachliche Aufklärungskampagne unterstützen', cost: 2, note: 'Mehr Wissen, positive Spätfolgen für Umweltbewusstsein.', values: { 3: 3 }, delayed: [{ dueRoundOffset: 2, target: 0, source: 3, amount: 2, label: 'Mehr Umweltbewusstsein in der Bevölkerung' }] },
      { label: 'Debatte unkommentiert lassen', cost: 0, note: 'Keine unmittelbare Veränderung.', values: {} }
    ]
  },
  {
    id: 'exportstopp', tag: 'AUSSENHANDEL', tone: 'bad', title: 'Handelshemmnisse auf dem Weltmarkt',
    text: 'Wichtige Absatzmärkte schließen sich für heimische Güter. Besonders energieintensive Industrien geraten unter Druck.',
    condition: state => state.values[1] >= 13,
    choices: [
      { label: 'Umstellung auf Binnennachfrage fördern', cost: 2, note: 'Federt den Produktionsrückgang ab.', values: { 1: -1, 4: 1 } },
      { label: 'Strukturwandel zulassen', cost: 0, note: 'Produktion sinkt, dafür entspannt sich kurzfristig die Umwelt.', values: { 1: -3, 2: -2, 4: -1 } }
    ]
  },
  {
    id: 'waldbrand', tag: 'ÖKOSYSTEM', tone: 'bad', title: 'Waldbrände im Norden',
    text: 'Trockene Böden und hohe Temperaturen führen zu großflächigen Bränden. Rauchwolken ziehen über die Städte.',
    condition: state => state.values[0] < 12 || state.values[2] > 16,
    choices: [
      { label: 'Großalarm und Wiederaufforstung', cost: 3, note: 'Schützt Leben und beginnt sofort mit der Regeneration.', values: { 4: 1, 0: 2, 2: -1 } },
      { label: 'Feuer bekämpfen, Wiederaufbau später', cost: 1, note: 'Rauch und Waldverlust belasten die kommenden Jahre.', values: { 2: 2, 4: -1 }, delayed: [{ dueRoundOffset: 1, target: 2, source: 2, amount: 2, label: 'Nachwirkungen der Waldbrände' }] }
    ]
  },
  {
    id: 'pflegeinitiative', tag: 'SOZIALES', tone: 'good', title: 'Bürgerisches Pflege- und Nachbarschaftsnetz',
    text: 'Ehrenamtliche und Kommunen bauen Nachbarschaftshilfen, Betreuungsangebote und gemeinschaftliche Gärten auf.',
    condition: state => state.values[3] >= 6,
    choices: [
      { label: 'Kommunale Räume und Mittel bereitstellen', cost: 2, note: 'Lebensqualität und Aufklärung profitieren.', values: { 4: 3, 3: 1 } },
      { label: 'Eigenständig weiterwachsen lassen', cost: 0, note: 'Kleiner Effekt ohne Budgetbelastung.', values: { 4: 1 } }
    ]
  },
  {
    id: 'streikwelle', tag: 'KONFLIKT', tone: 'warn', title: 'Streikwelle in Schlüsselbranchen',
    text: 'Beschäftigte fordern faire Arbeitsbedingungen und Preisausgleich. Die Produktion stockt.',
    condition: state => state.values[4] < 12,
    choices: [
      { label: 'Tarifvertrag und Sozialausgleich finanzieren', cost: 3, note: 'Beruhigt die Lage und verbessert die Lebensqualität.', values: { 4: 3, 7: 2, 1: -1 } },
      { label: 'Streik aussitzen', cost: 0, note: 'Produktion fällt und die Stimmung wird aufgeheizt.', values: { 1: -2, 7: -3, 4: -1 } }
    ]
  },
  {
    id: 'saubere-wasserwerke', tag: 'INFRASTRUKTUR', tone: 'mid', title: 'Kommunen wollen Wasserwerke modernisieren',
    text: 'Eine regionale Initiative bietet an, veraltete Leitungsnetze gemeinsam mit Abwasseraufbereitung zu sanieren.',
    condition: () => true,
    choices: [
      { label: 'Investitionsprogramm gemeinsam tragen', cost: 2, note: 'Dauerhafte Entlastung der Gewässer und der Lebensqualität.', values: { 0: 1, 4: 1 }, modifiers: [{ label: 'Sauberes Wasser', remaining: 3, values: { 2: -1 } }] },
      { label: 'Auf kommunale Eigenmittel verweisen', cost: 0, note: 'Keine sofortige Entlastung.', values: { 7: -1 } }
    ]
  },
  {
    id: 'demografie-gipfel', tag: 'DEMografie', tone: 'mid', title: 'Kommission zur demografischen Zukunft',
    text: 'Die Alterspyramide verschiebt sich. Eine unabhängige Kommission legt mehrere Szenarien für Familienpolitik und Migration vor.',
    condition: state => state.round >= 3,
    choices: [
      { label: 'Familienfreundliche Infrastruktur stärken', cost: 2, note: 'Lebensqualität und ausgewogene Vermehrungsrate werden unterstützt.', values: { 4: 2, 5: -1 } },
      { label: 'Transparenzbericht zur Bevölkerung veröffentlichen', cost: 0, note: 'Mehr Aufklärung über langfristige Zusammenhänge.', values: { 3: 2 } }
    ]
  },
  {
    id: 'automation', tag: 'TECHNOLOGIE', tone: 'good', title: 'Automatisierungsschub in der Industrie',
    text: 'Neue Maschinen könnten die Effizienz deutlich steigern. Gewerkschaften warnen vor Arbeitsplatzverlusten.',
    condition: state => state.values[3] >= 7,
    choices: [
      { label: 'Gemeinsam mit Qualifizierung einführen', cost: 2, note: 'Produktion steigt moderat, Bildung und Lebensqualität gleichen Druck aus.', values: { 1: 2, 3: 2, 4: 1, 2: 1 } },
      { label: 'Schnelle Produktionssteigerung ohne Begleitung', cost: 0, note: 'Maximaler kurzfristiger Schub mit sozialer und ökologischer Reibung.', values: { 1: 4, 2: 2, 4: -2 } }
    ]
  },
  {
    id: 'debt-ceiling-us', system: 'usa', tag: 'WIRTSCHAFT', tone: 'warn', title: 'Showdown um die Schuldenobergrenze',
    text: 'Kongress und Regierung ringen um die Anhebung der Verschuldungsgrenze. Ohne Einigung droht ein Shutdown wichtiger Bundesprogramme.',
    condition: () => true,
    choices: [
      { label: 'Grenze erhöhen und Haushalt durchziehen', cost: 0, note: '+6 AP sofort, Staatschulden +10, leichtes Vertrauensproblem.', debtDelta: 10, apDelta: 6, values: { 7: -1 } },
      { label: 'Strikter Sparkurs als Signal', cost: 0, note: 'Tilgt 8 Schulden aus dem Etat und kürzt kurzfristig Produktion und Sozialausgaben.', debtDelta: -8, values: { 1: -2, 4: -2, 7: 1 } }
    ]
  },
  {
    id: 'lobby-dereg-us', system: 'usa', tag: 'WIRTSCHAFT', tone: 'mid', title: 'Lobbydruck für den Abbau von Umweltauflagen',
    text: 'Große Branchenversammlungen versprechen Jobs und Wachstum, wenn Energie- und Emissionsauflagen gelockert werden.',
    condition: () => true,
    choices: [
      { label: 'Auflagen lockern und Wachstum nutzen', cost: 0, note: 'Produktion steigt kräftig, die Umwelt trägt den Preis.', values: { 1: 3, 2: 3 } },
      { label: 'Standards verteidigen und öffentlich erklären', cost: 2, note: 'Kostet AP, stärkt aber Sanierung, Aufklärung und Wählervertrauen.', values: { 0: 1, 3: 1, 7: 2 } }
    ]
  },
  {
    id: 'credit-wave-us', system: 'usa', tag: 'WIRTSCHAFT', tone: 'good', title: 'Kreditwelle an den Finanzmärkten',
    text: 'Günstige Kredite stehen bereit. Staaten und Unternehmen können in Rekordtempo Kapazitäten aufbauen.',
    condition: state => state.values[1] >= 8,
    choices: [
      { label: 'Volle Kreditoffensive fahren', cost: 0, note: '+4 AP aus Kreditaufnahme, Produktion +3, Schulden +8.', debtDelta: 8, apDelta: 4, values: { 1: 3, 2: 1 } },
      { label: 'Kredit boom nur selektiv nutzen', cost: 0, note: 'Maßvoller Schub für Lebensqualität und Produktion.', values: { 1: 1, 4: 1 } }
    ]
  },
  {
    id: 'local-debt-cn', system: 'china', tag: 'WIRTSCHAFT', tone: 'bad', title: 'Verdeckte Schulden der Provinzen aufgedeckt',
    text: 'Kommunale Finanzierungsfahrzeuge melden Zahlungsschwierigkeiten. Lange Zeit wurde die Größenordnung aus der Berichterstattung herausgefiltert.',
    condition: () => true,
    choices: [
      { label: 'Zentraler Rettungs- und Sanierungsschirm', cost: 4, note: 'Stabilisiert Lebensqualität und Wirtschaft, belastet aber die Zentralen Mittel.', values: { 4: 2, 1: 1, 7: 1 }, modifiers: [{ label: 'Kommunale Sanierungslast', remaining: 3, apPerRound: -2 }] },
      { label: 'Lokale Träger selbst haften lassen', cost: 0, note: 'Spart Zentralbudget, trifft aber Produktion und Lebensqualität hart.', values: { 1: -3, 4: -2, 7: -2 } }
    ]
  },
  {
    id: 'megaproject-cn', system: 'china', tag: 'ÖKOSYSTEM', tone: 'warn', title: 'Mega-Staudamm und Industriekorridor: Warnungen intern',
    text: 'Ingenieurinnen und lokale Behörden warnen vor geologischen Risiken und Resettlement-Problemen. Die politische Führung will das Vorhaben schnell abschließen.',
    condition: () => true,
    choices: [
      { label: 'Durchziehen – Tempo und Größe demonstrieren', cost: 0, note: 'Großer Schub bei Sanierung und Produktion, aber massive Umwelt- und Vertrauensnebenwirkungen.', values: { 0: 4, 1: 2, 2: 4, 7: -2 } },
      { label: 'Expertenprüfung und Umplanung anordnen', cost: 2, note: 'Langsamere Planung zeigt die Schwäche der Ein-Parteien-Korrektur – verhindert aber Schäden.', values: { 0: 2, 3: 2, 2: -1 } }
    ]
  },
  {
    id: 'data-truth-cn', system: 'china', tag: 'POLITIK', tone: 'mid', title: 'Debatte über behördliche Datenqualität',
    text: 'Abweichungen zwischen lokalen Erfolgsmeldungen und gemessener Luft- und Wasserqualität führen zu wachsender Verunsicherung.',
    condition: state => state.values[3] >= 5 || state.values[2] >= 16,
    choices: [
      { label: 'Unabhängige Messung und offene Berichte zulassen', cost: 1, note: 'Mehr Aufklärung und bessere Umweltsteuerung, kurzfristig weniger politische Kontrolle.', values: { 3: 3, 2: -1, 7: -2 } },
      { label: 'Kontrolle der Berichterstattung verschärfen', cost: 0, note: 'Stabilisiert oberflächlich die Ruhe, verringert aber Aufklärung und echte Fehlerkorrektur.', values: { 7: 2, 3: -2 } }
    ]
  },
  {
    id: 'council-veto-eu', system: 'eu', tag: 'POLITIK', tone: 'warn', title: 'Blockade im Ministerrat',
    text: 'Drei Mitgliedstaaten blockieren eine zentrale Reform. Die Kompromissfindung zieht sich über Monate hin – während die Zustimmung im Alltag verlangt wird.',
    condition: () => true,
    choices: [
      { label: 'Breiten Interessenausgleich herstellen', cost: 3, note: 'Kostet AP für Ausgleichszahlungen, stärkt aber Vertrauen und Lebensqualität.', values: { 4: 2, 7: 3, 3: 1 } },
      { label: 'Vorerst nur bestehende Regeln anwenden', cost: 0, note: 'Keine Zusatzkosten, aber spürbare Reformmüdigkeit.', values: { 7: -2, 3: -1 } }
    ]
  },
  {
    id: 'citizen-panel-eu', system: 'eu', tag: 'GESELLSCHAFT', tone: 'good', title: 'Transnationaler Bürgerrat zu Klima und Alltag',
    text: 'Zufällig ausgewählte Bürgerinnen und Bürger erarbeiten gemeinsam mit Wissenschaftlerinnen Empfehlungen für einen gerechten ökologischen Wandel.',
    condition: state => state.values[3] >= 6,
    choices: [
      { label: 'Empfehlungen verbindlich aufgreifen', cost: 1, note: 'Stärkt Aufklärung, Sanierung und gemeinsames Vertrauen.', values: { 0: 2, 3: 2, 7: 2 } },
      { label: 'Empfehlungen als unverbindliche Analyse ablegen', cost: 0, note: 'Kleiner Wissensgewinn ohne Durchsetzungsdruck.', values: { 3: 1 } }
    ]
  },
  {
    id: 'supply-standards-eu', system: 'eu', tag: 'WIRTSCHAFT', tone: 'mid', title: 'Streit um verbindliche Lieferketten- und Klimanormen',
    text: 'Verbraucherverbände fordern strenge Standards, Exportbranchen warnen vor zusätzlichen Kosten und Bürokratie.',
    condition: () => true,
    choices: [
      { label: 'Einheitliche hohe Standards beschließen', cost: 2, note: 'Sanierung und Vertrauen steigen, kurzfristige Produktionsreibung bleibt.', values: { 0: 3, 2: -2, 1: -1, 7: 1 } },
      { label: 'Auf freiwillige Selbstverpflichtung setzen', cost: 0, note: 'Kurzfristiger Produktionsimpuls bei leicht höherer Umweltlast.', values: { 1: 2, 2: 1 } }
    ]
  }
];

export function pickDynamicEvent(state) {
  if (state.round - state.lastEventRound < 1) return null;
  const matchesSystem = event => !event.system || event.system === (state.systemId || 'klassik');
  const eligible = EVENTS.filter(event => matchesSystem(event) && !state.seenEvents.slice(-7).includes(event.id) && event.condition(state));
  const pool = eligible.length ? eligible : EVENTS.filter(event => matchesSystem(event) && event.condition(state));
  if (!pool.length) return null;
  const idx = Math.floor(nextRandom(state) * pool.length);
  return pool[idx];
}

export function applyEventChoice(state, choiceIndex) {
  const next = structuredClone(state);
  const event = EVENTS.find(e => e.id === next.pendingEvent);
  if (!event) return next;
  const choice = event.choices[choiceIndex] || event.choices[0];
  if (choice.cost > freeAP(next)) return next;
  next.ap -= choice.cost;
  const changes = [];
  if (choice.values) {
    for (const [keyStr, amount] of Object.entries(choice.values)) {
      const key = Number(keyStr);
      const prev = next.values[key];
      next.values[key] = clamp(prev + amount, VARIABLES[key].min, VARIABLES[key].max);
      changes.push({ target: key, delta: next.values[key] - prev });
    }
  }
  if (choice.apDelta) next.ap = Math.max(0, next.ap + choice.apDelta);
  if (event.id === 'hitzesommer') next.heatwaveUntilRound = next.round + 1;
  if (choice.debtDelta) {
    const system = getPoliticalSystem(next.systemId);
    next.debt = Math.max(0, Math.min(system.maxDebt || 50, (next.debt || 0) + choice.debtDelta));
  }
  for (const delay of choice.delayed || []) {
    next.delayedEffects.push({
      dueRound: next.round + delay.dueRoundOffset,
      target: delay.target,
      source: delay.source,
      amount: delay.amount,
      label: delay.label
    });
  }
  for (const mod of choice.modifiers || []) {
    next.modifiers.push({ ...mod });
  }
  next.seenEvents.push(event.id);
  next.lastEventRound = next.round;
  next.pendingEvent = null;
  next.eventLog.unshift({ round: next.round, title: event.title, choice: choice.label, note: choice.note, changes });
  if (next.history.length) next.history[next.history.length - 1].ap = next.ap;
  return next;
}

export function getForecast(state, allocations) {
  const first = simulateRound({ ...state, options: { ...state.options, dynamicEvents: false } }, allocations).state;
  return first;
}

export function compactForecastState(state) {
  const copy = { ...state };
  copy.history = [];
  copy.systemLog = [];
  copy.eventLog = [];
  copy.lastTrace = [];
  copy.consensusQueue = (state.consensusQueue || []).map(item => ({ ...item }));
  copy.delayedEffects = (state.delayedEffects || []).map(item => ({ ...item }));
  copy.modifiers = (state.modifiers || []).map(item => ({ ...item }));
  copy.cooldowns = { ...(state.cooldowns || {}) };
  copy.values = [...state.values];
  copy.options = { ...(state.options || {}), dynamicEvents: false };
  return copy;
}

export function getThreeYearForecast(state, allocations) {
  const snapshots = [{ label: 'Heute', values: [...state.values], ap: state.ap, debt: state.debt || 0, status: state.status }];
  let simState = structuredClone(compactForecastState(state));
  let plan = { ...allocations };
  for (let year = 1; year <= 3; year++) {
    if (simState.status !== 'running') {
      snapshots.push({ label: `+${year} Jahr${year > 1 ? 'e' : ''}`, values: [...simState.values], ap: simState.ap, debt: simState.debt || 0, status: simState.status });
      continue;
    }
    plan = scalePlanToBudget(simState, plan, simState.ap);
    simState = simulateRound({ ...simState, pendingEvent: null, options: { ...simState.options, dynamicEvents: false } }, plan).state;
    snapshots.push({ label: `+${year} Jahr${year > 1 ? 'e' : ''}`, values: [...simState.values], ap: simState.ap, debt: simState.debt || 0, status: simState.status });
  }
  return snapshots;
}

function longTermScore(state, values, ap, status = 'running', debt = state.debt || 0) {
  if (status === 'coup' || status === 'collapse') return -900;
  const weights = [1.0, 1.05, 1.45, 1.0, 1.55, 1.15, 1.05, 1.45];
  const qualitySum = values.reduce((sum, v, i) => sum + qualityOf(i, v) * weights[i], 0) / weights.reduce((a, b) => a + b, 0);
  let penalty = 0;
  if (values[7] <= -2) penalty += (-2 - values[7]) * 0.28;
  if (values[4] <= 7) penalty += (7 - values[4]) * 0.14;
  if (values[2] >= 21) penalty += (values[2] - 21) * 0.09;
  if (values[5] >= 23) penalty += (values[5] - 23) * 0.06;
  const overshoot = Math.max(0, values[0] - 25) * 0.6 + Math.max(0, values[3] - 27) * 0.8 + Math.max(0, values[4] - 28) * 0.5;
  const debtPenalty = debt * 0.42 + Math.max(0, debt - 18) * 1.6;
  return qualitySum * 100 + Math.min(ap, 20) * 0.65 - penalty * 10 - overshoot - debtPenalty;
}

export function scalePlanToBudget(state, plan, budget = state.ap) {
  const capBudget = Math.max(0, Math.floor(budget));
  const items = DIRECT_VARS.map(key => {
    const maxPos = VARIABLES[key].max - state.values[key];
    const minNeg = -(state.values[key] - VARIABLES[key].min);
    const minAllowed = key === 1 ? minNeg : 0;
    const value = Math.round(clamp(Number(plan[key] || 0), minAllowed, maxPos));
    return { key, sign: value < 0 ? -1 : 1, abs: Math.abs(value), maxAbs: Math.abs(value), remainder: 0, base: 0 };
  });
  const totalAbs = items.reduce((s, it) => s + it.abs, 0);
  if (totalAbs <= capBudget) return Object.fromEntries(items.map(it => [it.key, it.sign * it.abs]));

  const ratio = capBudget / Math.max(1, totalAbs);
  let assigned = 0;
  for (const it of items) {
    const quota = it.abs * ratio;
    it.base = Math.floor(quota);
    it.remainder = quota - it.base;
    assigned += it.base;
  }
  const order = [...items].sort((a, b) => (b.remainder - a.remainder) || (b.abs - a.abs) || (a.key - b.key));
  let remaining = capBudget - assigned;
  let guard = 0;
  while (remaining > 0 && guard++ < 64) {
    let progressed = false;
    for (const it of order) {
      if (remaining <= 0) break;
      if (it.base < it.maxAbs) { it.base += 1; remaining -= 1; progressed = true; }
    }
    if (!progressed) break;
  }
  return Object.fromEntries(items.map(it => [it.key, it.sign * it.base]));
}

function systemSpecialCandidates(state) {
  const clean = clearAllocations(state);
  const candidates = [];
  const add = (name, plan, special) => {
    const actionCost = special ? (SPECIAL_ACTIONS.find(a => a.id === special.actionId)?.cost || 0) + (special.payload?.fastTrack ? (SPECIAL_ACTIONS.find(a => a.id === special.actionId)?.fastTrackCost || 0) : 0) : 0;
    const repay = special?.repay || 0;
    const afterCostBudget = Math.max(0, clean.ap - actionCost - repay);
    const boundedPlan = scalePlanToBudget(clean, plan, afterCostBudget);
    candidates.push({ name, plan: boundedPlan, special: special ? { ...special, cost: actionCost } : null });
  };

  if (state.systemId === 'usa') {
    add('Konjunkturpaket + grüne Begleitung', { 0: 3, 1: 0, 4: 2, 3: 2 }, { actionId: 'usStimulus', payload: {}, label: 'Konjunkturpaket' });
    add('Konjunkturpaket + Bildungsoffensive', { 0: 2, 1: 0, 4: 1, 3: 3 }, { actionId: 'usStimulus', payload: {}, label: 'Konjunkturpaket' });
    add('Deregulierung mit Umweltabpufferung', { 0: 4, 1: 1, 4: 2, 3: 3 }, { actionId: 'usDereg', payload: {}, label: 'Deregulierung' });
    add('Deregulierung + sozialer Ausgleich', { 0: 3, 1: 2, 4: 3, 3: 1 }, { actionId: 'usDereg', payload: {}, label: 'Deregulierung' });
    if ((state.debt || 0) >= 10) {
      add('Schuldenbremse und Konsolidierung', { 0: 2, 1: 0, 4: 2, 3: 2 }, { actionId: 'usStimulus', payload: {}, label: 'Schuldenabbau + Konjunktur', repay: Math.min(10, state.debt) });
    }
  } else if (state.systemId === 'china') {
    const focusPlans = {
      industry: { 0: 3, 1: 0, 4: 2, 3: 2 },
      green: { 0: 0, 1: 0, 4: 3, 3: 2 },
      tech: { 0: 2, 1: 0, 4: 3, 3: 0 },
      welfare: { 0: 3, 1: 0, 4: 1, 3: 2 }
    };
    for (const focus of Object.values(CHINA_PLAN_FOCUSES)) {
      add(`Fünfjahresplan: ${focus.name}`, focusPlans[focus.id], { actionId: 'cnPlan', payload: { focus: focus.id }, label: `Plan ${focus.name}` });
    }
    for (const key of DIRECT_VARS) {
      const thresholds = { 0: 14, 1: 12, 3: 14, 4: 14 };
      if (state.values[key] < thresholds[key]) {
        const plan = { 0: 1, 1: 0, 4: 1, 3: 1 };
        plan[key] = 2;
        add(`Sofortbau: ${VARIABLES[key].name}`, plan, { actionId: 'cnMega', payload: { lever: key }, label: `Sofortbau ${VARIABLES[key].name}` });
      }
    }
  } else if (state.systemId === 'eu') {
    add('Grün-sozialer Pakt im Konsens', { 0: 1, 1: 0, 4: 1, 3: 2 }, { actionId: 'euPact', payload: { fastTrack: false }, label: 'Grün-sozialer Pakt' });
    add('Grün-sozialer Pakt per Schnellverfahren', { 0: 1, 1: -1, 4: 1, 3: 2 }, { actionId: 'euPact', payload: { fastTrack: true }, label: 'Pakt-Schnellverfahren' });
    add('Forschungsoffensive im Konsens', { 0: 2, 1: 0, 4: 2, 3: 0 }, { actionId: 'euResearch', payload: { fastTrack: false }, label: 'Forschungsoffensive' });
    add('Klima-Forschung per Schnellverfahren', { 0: 2, 1: -1, 4: 1, 3: 1 }, { actionId: 'euResearch', payload: { fastTrack: true }, label: 'Forschung-Schnellverfahren' });
  }
  return candidates;
}

export function applyAdvisorRecommendation(state, recommendation) {
  let next = clearAllocations(state);
  const special = recommendation?.special;
  if (special) {
    if (special.repay) next = repayDebt(next, special.repay);
    next = applySpecialAction(next, special.actionId, special.payload || {});
  }
  const plan = recommendation?.allocation || {};
  for (const key of DIRECT_VARS) {
    const target = plan[key] || 0;
    let guard = 0;
    while (next.allocations[key] !== target && guard++ < 64) {
      const diff = target - next.allocations[key];
      const stepped = adjustAllocation(next, key, Math.sign(diff));
      if (stepped === next) break;
      next = stepped;
    }
  }
  return next;
}

export function getAdvisorAnalysis(state, currentDraft = state.allocations) {
  const strategies = [
    { name: 'Behutsamer Ausgleich', plan: { 0: 2, 1: 0, 4: 2, 3: 2 }, special: null },
    { name: 'Ökologische Modernisierung', plan: { 0: 4, 1: -1, 4: 1, 3: 2 }, special: null },
    { name: 'Bildung und Gesellschaft', plan: { 0: 1, 1: 0, 4: 2, 3: 4 }, special: null },
    { name: 'Wirtschaftlicher Impuls', plan: { 0: 1, 1: 4, 4: 1, 3: 0 }, special: null },
    { name: 'Krisenabsicherung', plan: { 0: 2, 1: 0, 4: 4, 3: 2 }, special: null }
  ];
  for (let i = 0; i < 90; i++) {
    const raw = {};
    for (const key of DIRECT_VARS) {
      const spread = key === 1 ? 5 : 6;
      raw[key] = Math.round((Math.sin((i + 1) * (key + 2) * 12.9898 + state.round * 3.7) * 0.5 + 0.5) * spread * 2 - spread);
    }
    strategies.push({ name: `Variante ${i + 1}`, plan: raw, special: null });
  }
  strategies.push(...systemSpecialCandidates(state));

  let best = null;
  for (const strategy of strategies) {
    let base = clearAllocations(state);
    if (strategy.special?.repay) {
      const repaid = repayDebt(base, strategy.special.repay);
      if (repaid === base) continue;
      base = repaid;
    }
    if (strategy.special) {
      const acted = applySpecialAction(base, strategy.special.actionId, strategy.special.payload || {});
      if (acted === base) continue;
      base = acted;
    }
    const plan = scalePlanToBudget(base, strategy.plan, base.ap);
    const forecast = getThreeYearForecast(base, plan);
    const score = forecast.slice(1).reduce((sum, snap, i) => sum + longTermScore(base, snap.values, snap.ap, snap.status, snap.debt) * (i === 2 ? 1.5 : 1), 0) - spentAP(plan) * 1.8 - (strategy.special ? 2.5 : 0);
    if (!best || score > best.score) best = { ...strategy, plan, forecast, score };
  }

  const currentForecast = getThreeYearForecast(state, scalePlanToBudget(state, currentDraft));
  const baselineForecast = getThreeYearForecast(state, { 0: 0, 1: 0, 3: 0, 4: 0 });
  const after3 = best.forecast[3].values;
  const base3 = baselineForecast[3].values;
  const now = state.values;

  const tips = [];
  if (now[2] > 15) tips.push(`Umweltbelastung ist mit ${now[2]} kritisch: sie mindert bereits Lebensqualität und wirkt über die Gesundheitsschleife noch einmal in der Folgerunde.`);
  if (now[1] >= 17) tips.push(`Produktion bei ${now[1]} liegt im Überkapazitätsbereich – jeder weitere Zuwachs belastet die Umwelt stark, bringt aber kaum noch Haushaltspunkte.`);
  if (now[7] <= 4) tips.push(`Politisches Vertrauen (${now[7]}) ist niedrig. Stabile Lebensqualität über mehrere Runden ist der zuverlässigste Ausweg aus der Protestspirale.`);
  if (now[3] < 10) tips.push('Aufklärung unter 10: erste Investitionen wirken kulturell anfangs sogar abweisend, ab Niveau 10 kippt die Wirkung in positive Selbstverstärkung.');
  if (now[5] >= 23) tips.push('Hohe Vermehrungsrate treibt die Bevölkerung weiter an. Aufklärung wirkt hier verzögert, sollte aber rechtzeitig starten.');
  if (best.special) tips.push(`Der Plan nutzt eure System-Macht (${best.special.label})${best.special.repay ? ' inklusive Schuldentilgung' : ''} – beim Übernehmen wird sie sofort beschlossen und der Rest im Haushaltsentwurf verplant.`);
  if (tips.length < 2) tips.push('Das System ist noch im mittleren Bereich. Achten Sie auf das Verhältnis von Produktion (Versorgung und Budget) zu Umweltbelastung und Lebensqualität.');
  tips.push(`Prognose ohne neuen Einsatz: Umweltbelastung ${now[2]} → ${base3[2]}, Lebensqualität ${now[4]} → ${base3[4]} in drei Jahren.`);

  const parts = [];
  if (best.special) parts.push(`${best.special.label} (${best.special.cost + (best.special.repay || 0)} AP)`);
  for (const key of DIRECT_VARS) {
    const val = best.plan[key];
    if (val !== 0) parts.push(`${VARIABLES[key].name} ${val > 0 ? '+' : ''}${val}`);
  }

  const totalCandidates = strategies.length;
  return {
    title: best.name,
    allocation: best.plan,
    special: best.special || null,
    forecast: best.forecast,
    baselineForecast,
    summary: parts.length ? parts.join(' · ') : 'Dieses Jahr ohne Umschichtung das System arbeiten lassen',
    rationale: `Der Vorschlag wurde zusammen mit ${totalCandidates - 1} Alternativen inklusive ${state.systemId === 'klassik' ? 'Budget- und Kettenstrategien' : 'System-Sonderaktionen'} über rund ${totalCandidates * 3} simulierte Haushaltsübergänge mit Rückkopplungen und Verzögerungen getestet. Nach drei Jahren ohne Zufallsereignisse erwarten ihn Lebensqualität ${after3[4]} (Trend ohne Eingriff: ${base3[4]}), Umweltbelastung ${after3[2]} (Trend: ${base3[2]}) und Politik ${after3[7]} (Trend: ${base3[7]}).`,
    currentDelta3: currentForecast[3].values.map((v, i) => v - now[i]),
    tips: tips.slice(0, 3)
  };
}

export function evaluateBalance(state) {
  const avg = state.values.reduce((sum, v, i) => sum + qualityOf(i, v), 0) / 8;
  const base = Math.round(avg * 80 + Math.min(20, state.totalScore / Math.max(1, state.completedRounds) * 0.22));
  const score = clamp(base + (isIdealState(state.values) ? 10 : 0), 0, 100);
  let rank = 'Kurzsichtiger Taktierer';
  if (state.status === 'coup') rank = 'Gestürzte Regierung';
  else if (state.status === 'collapse') rank = 'Systemkollaps';
  else if (isIdealState(state.values)) rank = 'Kybernetische Meisterregierung';
  else if (score >= 78) rank = 'Weitsichtige Strategin / Stratege';
  else if (score >= 62) rank = 'Stabilisator mit Blick fürs Ganze';
  else if (score >= 48) rank = 'Pragmatischer Gleichgewichtshüter';
  return { score, rank };
}
