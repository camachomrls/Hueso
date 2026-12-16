import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { InstrumentCategory } from '@hueso/shared';

export interface SeedState {
  code: string;
  name: string;
  ianaTimezone: string;
  isPriority: boolean;
}

export interface SeedMunicipality {
  stateCode: string;
  name: string;
  slug: string;
  searchAliases: string | null;
  isPriority: boolean;
}

interface RawInegiMunicipality {
  cvegeo: string;
  stateCode: string;
  name: string;
  slug: string;
}

export interface SeedInstrument {
  slug: string;
  name: string;
  category: InstrumentCategory;
  sortOrder: number;
}

export interface SeedGenre {
  slug: string;
  name: string;
  sortOrder: number;
}

export const SEED_STATES: readonly SeedState[] = [
  { code: 'CHP', name: 'Chiapas', ianaTimezone: 'America/Mexico_City', isPriority: true },
  { code: 'AGU', name: 'Aguascalientes', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'BCN', name: 'Baja California', ianaTimezone: 'America/Tijuana', isPriority: false },
  {
    code: 'BCS',
    name: 'Baja California Sur',
    ianaTimezone: 'America/Mazatlan',
    isPriority: false,
  },
  { code: 'CAM', name: 'Campeche', ianaTimezone: 'America/Merida', isPriority: false },
  { code: 'CHH', name: 'Chihuahua', ianaTimezone: 'America/Chihuahua', isPriority: false },
  { code: 'CMX', name: 'Ciudad de México', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'COA', name: 'Coahuila', ianaTimezone: 'America/Monterrey', isPriority: false },
  { code: 'COL', name: 'Colima', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'DUR', name: 'Durango', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'GUA', name: 'Guanajuato', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'GRO', name: 'Guerrero', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'HID', name: 'Hidalgo', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'JAL', name: 'Jalisco', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'MEX', name: 'Estado de México', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'MIC', name: 'Michoacán', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'MOR', name: 'Morelos', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'NAY', name: 'Nayarit', ianaTimezone: 'America/Mazatlan', isPriority: false },
  { code: 'NLE', name: 'Nuevo León', ianaTimezone: 'America/Monterrey', isPriority: false },
  { code: 'OAX', name: 'Oaxaca', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'PUE', name: 'Puebla', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'QUE', name: 'Querétaro', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'ROO', name: 'Quintana Roo', ianaTimezone: 'America/Cancun', isPriority: false },
  { code: 'SLP', name: 'San Luis Potosí', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'SIN', name: 'Sinaloa', ianaTimezone: 'America/Mazatlan', isPriority: false },
  { code: 'SON', name: 'Sonora', ianaTimezone: 'America/Hermosillo', isPriority: false },
  { code: 'TAB', name: 'Tabasco', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'TAM', name: 'Tamaulipas', ianaTimezone: 'America/Monterrey', isPriority: false },
  { code: 'TLA', name: 'Tlaxcala', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'VER', name: 'Veracruz', ianaTimezone: 'America/Mexico_City', isPriority: false },
  { code: 'YUC', name: 'Yucatán', ianaTimezone: 'America/Merida', isPriority: false },
  { code: 'ZAC', name: 'Zacatecas', ianaTimezone: 'America/Mexico_City', isPriority: false },
];

const PRIORITY_CHIAPAS_SLUGS = new Set([
  'tuxtla-gutierrez',
  'san-cristobal-de-las-casas',
  'tapachula',
  'comitan-de-dominguez',
  'chiapa-de-corzo',
  'palenque',
  'tonala',
  'villaflores',
  'ocosingo',
  'cintalapa-de-figueroa',
  'huixtla',
  'berriozabal',
  'arriaga',
  'pichucalco',
  'motozintla',
  'reforma',
  'las-margaritas',
  'suchiapa',
  'ocozocoautla-de-espinosa',
]);

const MUNICIPALITY_SEARCH_ALIASES: Record<string, string> = {
  'CHP:ocozocoautla-de-espinosa': 'Coita Ocozocoautla',
  'CHP:san-cristobal-de-las-casas': 'San Cris SCLC Jovel',
  'CHP:tuxtla-gutierrez': 'Tuxtla',
  'CHP:comitan-de-dominguez': 'Comitan',
  'CHP:chiapa-de-corzo': 'Chiapa',
  'CHP:cintalapa-de-figueroa': 'Cintalapa',
  'TAB:centro': 'Villahermosa',
  'ROO:benito-juarez': 'Cancun Cancún',
  'ROO:playa-del-carmen': 'Solidaridad Playa',
  'CMX:alvaro-obregon': 'CDMX DF',
  'CMX:azcapotzalco': 'CDMX DF',
  'CMX:benito-juarez': 'CDMX DF Del Valle Narvarte',
  'CMX:coyoacan': 'CDMX DF',
  'CMX:cuajimalpa-de-morelos': 'CDMX DF Santa Fe',
  'CMX:cuauhtemoc': 'CDMX DF Roma Condesa Centro',
  'CMX:gustavo-a-madero': 'CDMX DF GAM',
  'CMX:iztacalco': 'CDMX DF',
  'CMX:iztapalapa': 'CDMX DF',
  'CMX:la-magdalena-contreras': 'CDMX DF',
  'CMX:miguel-hidalgo': 'CDMX DF Polanco',
  'CMX:milpa-alta': 'CDMX DF',
  'CMX:tlahuac': 'CDMX DF',
  'CMX:tlalpan': 'CDMX DF',
  'CMX:venustiano-carranza': 'CDMX DF',
  'CMX:xochimilco': 'CDMX DF',
  'NLE:monterrey': 'MTY Regio',
  'JAL:guadalajara': 'GDL Guanatos',
  'PUE:puebla': 'Angelopolis',
  'OAX:oaxaca-de-juarez': 'Oaxaca',
  'YUC:merida': 'Merida',
  'MEX:naucalpan-de-juarez': 'Naucalpan Satelite',
  'MEX:tlalnepantla-de-baz': 'Tlalnepantla',
  'MEX:ecatepec-de-morelos': 'Ecatepec',
  'GUA:leon': 'Leon',
};

function loadInegiMunicipalities(): RawInegiMunicipality[] {
  const localPath = fileURLToPath(new URL('./inegi-municipalities.json', import.meta.url));
  const fallbackSrcPath = fileURLToPath(
    new URL(
      '../../../../../src/infrastructure/database/seed/inegi-municipalities.json',
      import.meta.url,
    ),
  );
  const resolvedPath = existsSync(localPath) ? localPath : fallbackSrcPath;
  const raw = readFileSync(resolvedPath, 'utf8');
  return JSON.parse(raw) as RawInegiMunicipality[];
}

export const SEED_MUNICIPALITIES: readonly SeedMunicipality[] = loadInegiMunicipalities().map(
  (m) => ({
    stateCode: m.stateCode,
    name: m.name,
    slug: m.slug,
    searchAliases: MUNICIPALITY_SEARCH_ALIASES[`${m.stateCode}:${m.slug}`] ?? null,
    isPriority: m.stateCode === 'CHP' && PRIORITY_CHIAPAS_SLUGS.has(m.slug),
  }),
);

export const SEED_INSTRUMENTS: readonly SeedInstrument[] = [
  { slug: 'marimba', name: 'Marimba', category: 'PERCUSSION', sortOrder: 1 },
  { slug: 'bajo-electrico', name: 'Bajo eléctrico', category: 'STRINGS', sortOrder: 2 },
  {
    slug: 'contrabajo-tololoche',
    name: 'Contrabajo / Tololoche',
    category: 'STRINGS',
    sortOrder: 3,
  },
  { slug: 'bateria', name: 'Batería', category: 'PERCUSSION', sortOrder: 4 },
  { slug: 'trompeta', name: 'Trompeta', category: 'WIND', sortOrder: 5 },
  { slug: 'saxofon', name: 'Saxofón', category: 'WIND', sortOrder: 6 },
  { slug: 'acordeon', name: 'Acordeón', category: 'KEYS', sortOrder: 7 },
  {
    slug: 'bajo-quinto-sexto',
    name: 'Bajo quinto / Bajo sexto',
    category: 'STRINGS',
    sortOrder: 8,
  },
  { slug: 'guitarra', name: 'Guitarra', category: 'STRINGS', sortOrder: 9 },
  { slug: 'voz', name: 'Voz', category: 'VOCALS', sortOrder: 10 },
  { slug: 'teclado-piano', name: 'Teclado / Piano', category: 'KEYS', sortOrder: 11 },
  { slug: 'percusion', name: 'Percusión', category: 'PERCUSSION', sortOrder: 12 },
  { slug: 'vihuela', name: 'Vihuela', category: 'STRINGS', sortOrder: 13 },
  { slug: 'guitarron', name: 'Guitarrón', category: 'STRINGS', sortOrder: 14 },
  { slug: 'violin', name: 'Violín', category: 'STRINGS', sortOrder: 15 },
  { slug: 'trombon', name: 'Trombón', category: 'WIND', sortOrder: 16 },
  { slug: 'clarinete', name: 'Clarinete', category: 'WIND', sortOrder: 17 },
  { slug: 'tuba-sousafon', name: 'Tuba / Sousafón', category: 'WIND', sortOrder: 18 },
  { slug: 'requinto', name: 'Requinto', category: 'STRINGS', sortOrder: 19 },
  { slug: 'arpa', name: 'Arpa', category: 'STRINGS', sortOrder: 20 },
];

export const SEED_GENRES: readonly SeedGenre[] = [
  { slug: 'marimba-tradicional', name: 'Marimba tradicional', sortOrder: 1 },
  { slug: 'regional-mexicano', name: 'Regional mexicano', sortOrder: 2 },
  { slug: 'norteno', name: 'Norteño', sortOrder: 3 },
  { slug: 'versatil', name: 'Versátil', sortOrder: 4 },
  { slug: 'mariachi', name: 'Mariachi', sortOrder: 5 },
  { slug: 'cumbia', name: 'Cumbia', sortOrder: 6 },
  { slug: 'banda-sinaloense', name: 'Banda sinaloense', sortOrder: 7 },
  { slug: 'sierreno', name: 'Sierreño', sortOrder: 8 },
  { slug: 'bolero-trio', name: 'Bolero / Trío', sortOrder: 9 },
  { slug: 'salsa-tropical', name: 'Salsa / Tropical', sortOrder: 10 },
  { slug: 'son-jarocho-folclor', name: 'Son jarocho / Folclor', sortOrder: 11 },
  { slug: 'rock-pop', name: 'Rock / Pop', sortOrder: 12 },
  { slug: 'jazz-fusion', name: 'Jazz / Fusión', sortOrder: 13 },
  { slug: 'trova-acustico', name: 'Trova / Acústico', sortOrder: 14 },
  { slug: 'musica-sacra-ceremonial', name: 'Música sacra / Ceremonial', sortOrder: 15 },
];
