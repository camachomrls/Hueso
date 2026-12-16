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
  isPriority: boolean;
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

export const SEED_MUNICIPALITIES: readonly SeedMunicipality[] = [
  // Chiapas (priority launch market)
  { stateCode: 'CHP', name: 'Tuxtla Gutiérrez', slug: 'tuxtla-gutierrez', isPriority: true },
  {
    stateCode: 'CHP',
    name: 'San Cristóbal de las Casas',
    slug: 'san-cristobal-de-las-casas',
    isPriority: true,
  },
  { stateCode: 'CHP', name: 'Tapachula', slug: 'tapachula', isPriority: true },
  {
    stateCode: 'CHP',
    name: 'Comitán de Domínguez',
    slug: 'comitan-de-dominguez',
    isPriority: true,
  },
  { stateCode: 'CHP', name: 'Chiapa de Corzo', slug: 'chiapa-de-corzo', isPriority: true },
  { stateCode: 'CHP', name: 'Palenque', slug: 'palenque', isPriority: true },
  { stateCode: 'CHP', name: 'Tonalá', slug: 'tonala', isPriority: true },
  { stateCode: 'CHP', name: 'Villaflores', slug: 'villaflores', isPriority: true },
  { stateCode: 'CHP', name: 'Ocosingo', slug: 'ocosingo', isPriority: true },
  { stateCode: 'CHP', name: 'Cintalapa', slug: 'cintalapa', isPriority: true },
  { stateCode: 'CHP', name: 'Huixtla', slug: 'huixtla', isPriority: true },
  { stateCode: 'CHP', name: 'Berriozábal', slug: 'berriozabal', isPriority: true },
  { stateCode: 'CHP', name: 'Arriaga', slug: 'arriaga', isPriority: true },
  { stateCode: 'CHP', name: 'Pichucalco', slug: 'pichucalco', isPriority: true },
  { stateCode: 'CHP', name: 'Motozintla', slug: 'motozintla', isPriority: true },
  { stateCode: 'CHP', name: 'Reforma', slug: 'reforma', isPriority: true },
  { stateCode: 'CHP', name: 'Las Margaritas', slug: 'las-margaritas', isPriority: true },
  { stateCode: 'CHP', name: 'Suchiapa', slug: 'suchiapa', isPriority: true },

  // Major national music hubs
  { stateCode: 'CMX', name: 'Cuauhtémoc', slug: 'cuauhtemoc', isPriority: false },
  { stateCode: 'CMX', name: 'Coyoacán', slug: 'coyoacan', isPriority: false },
  { stateCode: 'CMX', name: 'Benito Juárez', slug: 'benito-juarez', isPriority: false },
  { stateCode: 'CMX', name: 'Iztapalapa', slug: 'iztapalapa', isPriority: false },
  { stateCode: 'JAL', name: 'Guadalajara', slug: 'guadalajara', isPriority: false },
  { stateCode: 'JAL', name: 'Zapopan', slug: 'zapopan', isPriority: false },
  { stateCode: 'NLE', name: 'Monterrey', slug: 'monterrey', isPriority: false },
  {
    stateCode: 'NLE',
    name: 'San Pedro Garza García',
    slug: 'san-pedro-garza-garcia',
    isPriority: false,
  },
  { stateCode: 'OAX', name: 'Oaxaca de Juárez', slug: 'oaxaca-de-juarez', isPriority: false },
  { stateCode: 'YUC', name: 'Mérida', slug: 'merida', isPriority: false },
  { stateCode: 'PUE', name: 'Puebla', slug: 'puebla', isPriority: false },
  { stateCode: 'TAB', name: 'Centro (Villahermosa)', slug: 'villahermosa', isPriority: false },
  { stateCode: 'VER', name: 'Veracruz', slug: 'veracruz', isPriority: false },
  { stateCode: 'VER', name: 'Xalapa', slug: 'xalapa', isPriority: false },
  { stateCode: 'ROO', name: 'Benito Juárez (Cancún)', slug: 'cancun', isPriority: false },
  {
    stateCode: 'ROO',
    name: 'Solidaridad (Playa del Carmen)',
    slug: 'playa-del-carmen',
    isPriority: false,
  },
  { stateCode: 'MEX', name: 'Toluca', slug: 'toluca', isPriority: false },
  { stateCode: 'MEX', name: 'Naucalpan de Juárez', slug: 'naucalpan-de-juarez', isPriority: false },
  { stateCode: 'GUA', name: 'León', slug: 'leon', isPriority: false },
  { stateCode: 'MIC', name: 'Morelia', slug: 'morelia', isPriority: false },
  { stateCode: 'SIN', name: 'Mazatlán', slug: 'mazatlan', isPriority: false },
  { stateCode: 'SIN', name: 'Culiacán', slug: 'culiacan', isPriority: false },
  { stateCode: 'SON', name: 'Hermosillo', slug: 'hermosillo', isPriority: false },
  { stateCode: 'BCN', name: 'Tijuana', slug: 'tijuana', isPriority: false },
  { stateCode: 'CHH', name: 'Chihuahua', slug: 'chihuahua', isPriority: false },
];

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
