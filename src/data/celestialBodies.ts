export type CelestialBodyId =
  | 'sun'
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'
  | 'pluto';

export interface InternalLayer {
  name: string;
  color: string;
  radiusRatio: number;
  summary: string;
}

export interface CelestialBody {
  id: CelestialBodyId;
  order: number;
  nameId: string;
  subtitle: string;
  accentColor: string;
  earthDiameterRatio: number;
  telemetry: {
    diameter: string;
    distanceFromSun: string;
    surfaceTemp: string;
    orbitalPeriod: string;
  };
  fact: string;
  visual: {
    orbitVisualRadius: number;
    orbitDistance: number;
    orbitSpeed: number;
    rotationSpeed: number;
    axialTiltDeg: number;
    hasRings?: boolean;
    ringInnerRatio?: number;
    ringOuterRatio?: number;
    ringColor?: string;
    hasAtmosphere?: boolean;
    atmosphereColor?: string;
    isEmissive?: boolean;
    initialAngle: number;
  };
  layers: readonly InternalLayer[];
  orbitTexturePath: string;
  detailTexturePath: string;
  audioPath: string;
  transcript: string;
}

export const CELESTIAL_BODIES: readonly CelestialBody[] = [
  {
    id: 'sun',
    order: 0,
    nameId: 'Matahari',
    subtitle: 'Bintang Katai Kuning',
    accentColor: '#F2B950',
    earthDiameterRatio: 109,
    telemetry: {
      diameter: '1.392.700 km',
      distanceFromSun: '0 km (Pusat)',
      surfaceTemp: '5.500 °C',
      orbitalPeriod: '230 Juta thn*',
    },
    fact: 'Matahari menyimpan 99,86% dari seluruh massa Tata Surya. Fusi hidrogen di intinya memancarkan energi yang menopang kehidupan di Bumi.',
    visual: {
      orbitVisualRadius: 0.145,
      orbitDistance: 0,
      orbitSpeed: 0,
      rotationSpeed: 0.18,
      axialTiltDeg: 7.25,
      isEmissive: true,
      initialAngle: 0,
    },
    layers: [
      { name: 'Inti Fusi', color: '#FFF4CC', radiusRatio: 0.28, summary: '~15 juta °C · Reaksi fusi hidrogen' },
      { name: 'Zona Radiasi', color: '#F7C95C', radiusRatio: 0.62, summary: 'Energi merambat lewat foton' },
      { name: 'Zona Konveksi', color: '#E88332', radiusRatio: 0.88, summary: 'Sirkulasi plasma panas-dingin' },
      { name: 'Fotosfer', color: '#F2B950', radiusRatio: 1.0, summary: 'Permukaan bercahaya ~5.500 °C' },
    ],
    orbitTexturePath: '/textures/orbit/sun.jpg',
    detailTexturePath: '/textures/detail/sun.jpg',
    audioPath: '/audio/sun.mp3',
    transcript:
      'Matahari adalah bintang katai kuning di pusat Tata Surya yang menyimpan hampir seluruh massa sistem kita. Di intinya yang mencapai lima belas juta derajat Celsius, fusi hidrogen mengubah massa menjadi cahaya dan panas yang menjaga delapan planet tetap beredar di orbitnya.',
  },
  {
    id: 'mercury',
    order: 1,
    nameId: 'Merkurius',
    subtitle: 'Planet Kebumian',
    accentColor: '#A59E94',
    earthDiameterRatio: 0.38,
    telemetry: {
      diameter: '4.879 km',
      distanceFromSun: '57,9 Juta km',
      surfaceTemp: '-180 s/d 430 °C',
      orbitalPeriod: '88 Hari',
    },
    fact: 'Meski paling dekat dengan Matahari, Merkurius tidak memiliki atmosfer tebal untuk menahan panas sehingga malam harinya membeku hingga -180 °C.',
    visual: {
      orbitVisualRadius: 0.03,
      orbitDistance: 0.24,
      orbitSpeed: 1.15,
      rotationSpeed: 0.14,
      axialTiltDeg: 0.03,
      initialAngle: 0.6,
    },
    layers: [
      { name: 'Inti Besi Padat', color: '#E5B869', radiusRatio: 0.42, summary: 'Paduan besi-nikel super padat' },
      { name: 'Inti Besi Cair', color: '#C87D4B', radiusRatio: 0.78, summary: 'Mencakup ~85% radius planet' },
      { name: 'Mantel Silikat', color: '#7D6E62', radiusRatio: 0.92, summary: 'Lapisan batuan silikat tipis' },
      { name: 'Kerak Kawah', color: '#A59E94', radiusRatio: 1.0, summary: 'Penuh kawah tumbukan purba' },
    ],
    orbitTexturePath: '/textures/orbit/mercury.jpg',
    detailTexturePath: '/textures/detail/mercury.jpg',
    audioPath: '/audio/mercury.mp3',
    transcript:
      'Merkurius adalah planet terkecil sekaligus terdekat dari Matahari, menyelesaikan satu putaran orbit hanya dalam delapan puluh delapan hari. Inti besinya luar biasa besar dibandingkan ukurannya, sementara ketiadaan atmosfer membuat suhu siang dan malamnya sangat ekstrem.',
  },
  {
    id: 'venus',
    order: 2,
    nameId: 'Venus',
    subtitle: 'Planet Kebumian',
    accentColor: '#D8B888',
    earthDiameterRatio: 0.95,
    telemetry: {
      diameter: '12.104 km',
      distanceFromSun: '108,2 Juta km',
      surfaceTemp: '465 °C',
      orbitalPeriod: '225 Hari',
    },
    fact: 'Venus adalah planet terpanas di Tata Surya akibat efek rumah kaca ekstrem, dan berotasi berlawanan arah dibanding hampir semua planet lain.',
    visual: {
      orbitVisualRadius: 0.044,
      orbitDistance: 0.34,
      orbitSpeed: 0.82,
      rotationSpeed: -0.09,
      axialTiltDeg: 177.4,
      hasAtmosphere: true,
      atmosphereColor: '#E6C68A',
      initialAngle: 2.1,
    },
    layers: [
      { name: 'Inti Besi-Nikel', color: '#E3B464', radiusRatio: 0.48, summary: 'Inti logam panas bertekanan tinggi' },
      { name: 'Mantel Batuan', color: '#B5633B', radiusRatio: 0.88, summary: 'Batuan silikat semi-cair' },
      { name: 'Kerak Basalt', color: '#9E7B56', radiusRatio: 0.96, summary: 'Dataran lava & gunung berapi' },
      { name: 'Awan Asam Sulfat', color: '#D8B888', radiusRatio: 1.0, summary: 'Atmosfer CO2 tebal 90× Bumi' },
    ],
    orbitTexturePath: '/textures/orbit/venus.jpg',
    detailTexturePath: '/textures/detail/venus.jpg',
    audioPath: '/audio/venus.mp3',
    transcript:
      'Venus sering disebut kembaran Bumi karena ukurannya hampir sama, namun atmosfer karbon dioksidanya yang sangat tebal memerangkap panas hingga empat ratus enam puluh lima derajat Celsius. Uniknya, Venus berotasi mundur sehingga Matahari terbit dari barat di permukaannya.',
  },
  {
    id: 'earth',
    order: 3,
    nameId: 'Bumi',
    subtitle: 'Planet Kebumian',
    accentColor: '#5C94BD',
    earthDiameterRatio: 1.0,
    telemetry: {
      diameter: '12.742 km',
      distanceFromSun: '149,6 Juta km',
      surfaceTemp: '15 °C (Rata-rata)',
      orbitalPeriod: '365,25 Hari',
    },
    fact: 'Satu-satunya planet yang diketahui menopang kehidupan, dilindungi medan magnet kuat dan 71% permukaannya tertutup air cair.',
    visual: {
      orbitVisualRadius: 0.048,
      orbitDistance: 0.45,
      orbitSpeed: 0.64,
      rotationSpeed: 0.52,
      axialTiltDeg: 23.44,
      hasAtmosphere: true,
      atmosphereColor: '#6EA8DC',
      initialAngle: 3.7,
    },
    layers: [
      { name: 'Inti Dalam', color: '#F5E1A4', radiusRatio: 0.24, summary: '~5.400 °C · Besi-nikel padat' },
      { name: 'Inti Luar', color: '#E07F3E', radiusRatio: 0.54, summary: 'Logam cair pembangkit medan magnet' },
      { name: 'Mantel Silikat', color: '#B34C32', radiusRatio: 0.91, summary: '~2.900 km · Penggerak tektonik' },
      { name: 'Kerak & Samudra', color: '#5C94BD', radiusRatio: 1.0, summary: '5–70 km · Lempeng benua & air cair' },
    ],
    orbitTexturePath: '/textures/orbit/earth.jpg',
    detailTexturePath: '/textures/detail/earth.jpg',
    audioPath: '/audio/earth.mp3',
    transcript:
      'Bumi berada di zona layak huni Tata Surya, tempat air dapat bertahan dalam wujud cair di permukaan. Inti luar besinya yang cair menghasilkan medan magnet pelindung dari angin Matahari, sementara kemiringan sumbu dua puluh tiga koma empat derajat menciptakan pergantian musim.',
  },
  {
    id: 'mars',
    order: 4,
    nameId: 'Mars',
    subtitle: 'Planet Kebumian',
    accentColor: '#C96B4B',
    earthDiameterRatio: 0.53,
    telemetry: {
      diameter: '6.779 km',
      distanceFromSun: '227,9 Juta km',
      surfaceTemp: '-65 °C (Rata-rata)',
      orbitalPeriod: '687 Hari',
    },
    fact: 'Rumah bagi Olympus Mons, gunung berapi terbesar di Tata Surya setinggi tiga kali Gunung Everest, dengan tanah kaya oksida besi.',
    visual: {
      orbitVisualRadius: 0.036,
      orbitDistance: 0.56,
      orbitSpeed: 0.49,
      rotationSpeed: 0.48,
      axialTiltDeg: 25.19,
      initialAngle: 5.1,
    },
    layers: [
      { name: 'Inti Besi-Sulfur', color: '#D99E5B', radiusRatio: 0.52, summary: 'Logam padat & cair kaya belerang' },
      { name: 'Mantel Silikat', color: '#9E4B35', radiusRatio: 0.89, summary: 'Batuan silikat tidak lagi aktif' },
      { name: 'Kerak Oksida Besi', color: '#C96B4B', radiusRatio: 1.0, summary: 'Debu merah berkarat & ngarai dalam' },
    ],
    orbitTexturePath: '/textures/orbit/mars.jpg',
    detailTexturePath: '/textures/detail/mars.jpg',
    audioPath: '/audio/mars.mp3',
    transcript:
      'Mars dikenal sebagai Planet Merah karena debu oksida besi yang menyelimuti seluruh permukaannya. Planet ini memiliki gunung berapi tertinggi di Tata Surya, Olympus Mons, serta jejak lembah sungai kuno yang menandakan air cair pernah mengalir miliaran tahun lalu.',
  },
  {
    id: 'jupiter',
    order: 5,
    nameId: 'Jupiter',
    subtitle: 'Raksasa Gas',
    accentColor: '#C99D73',
    earthDiameterRatio: 11.2,
    telemetry: {
      diameter: '139.820 km',
      distanceFromSun: '778,5 Juta km',
      surfaceTemp: '-110 °C (Awan)',
      orbitalPeriod: '11,86 Tahun',
    },
    fact: 'Planet terbesar di Tata Surya dengan Bintik Merah Raksasa—badai antisiklon lebih besar dari Bumi yang telah berputar berabad-abad.',
    visual: {
      orbitVisualRadius: 0.088,
      orbitDistance: 0.72,
      orbitSpeed: 0.31,
      rotationSpeed: 0.92,
      axialTiltDeg: 3.13,
      initialAngle: 1.2,
    },
    layers: [
      { name: 'Inti Batuan & Es', color: '#E0C79C', radiusRatio: 0.22, summary: 'Padat bertekanan jutaan atmosfer' },
      { name: 'Hidrogen Metalik', color: '#8FA4BD', radiusRatio: 0.68, summary: 'Konduktor medan magnet raksasa' },
      { name: 'Hidrogen Cair', color: '#C49A74', radiusRatio: 0.91, summary: 'Lautan gas terkompresi dalam' },
      { name: 'Atmosfer Pita Awan', color: '#C99D73', radiusRatio: 1.0, summary: 'Badai amonia & Great Red Spot' },
    ],
    orbitTexturePath: '/textures/orbit/jupiter.jpg',
    detailTexturePath: '/textures/detail/jupiter.jpg',
    audioPath: '/audio/jupiter.mp3',
    transcript:
      'Jupiter adalah planet terbesar di Tata Surya dengan diameter lebih dari sebelas kali Bumi. Meskipun ukurannya raksasa, Jupiter berotasi paling cepat—satu harinya kurang dari sepuluh jam—menciptakan pita awan bergolak dan badai abadi Great Red Spot.',
  },
  {
    id: 'saturn',
    order: 6,
    nameId: 'Saturnus',
    subtitle: 'Raksasa Gas Bercincin',
    accentColor: '#D7C28D',
    earthDiameterRatio: 9.45,
    telemetry: {
      diameter: '116.460 km',
      distanceFromSun: '1,43 Miliar km',
      surfaceTemp: '-140 °C (Awan)',
      orbitalPeriod: '29,45 Tahun',
    },
    fact: 'Sistem cincinnya membentang 282.000 km dari miliaran potongan es dan batuan, namun rata-rata ketebalannya hanya sekitar puluhan meter.',
    visual: {
      orbitVisualRadius: 0.076,
      orbitDistance: 0.92,
      orbitSpeed: 0.22,
      rotationSpeed: 0.82,
      axialTiltDeg: 26.73,
      hasRings: true,
      ringInnerRatio: 1.32,
      ringOuterRatio: 2.35,
      ringColor: '#D7C28D',
      initialAngle: 4.3,
    },
    layers: [
      { name: 'Inti Batuan & Es', color: '#D8BE8F', radiusRatio: 0.26, summary: 'Inti padat kaya silikat dan es' },
      { name: 'Hidrogen Metalik', color: '#8C9CAE', radiusRatio: 0.58, summary: 'Hidrogen terkompresi elektrik' },
      { name: 'Hidrogen Cair', color: '#C8B287', radiusRatio: 0.88, summary: 'Transisi cairan ke gas tebal' },
      { name: 'Atmosfer Gas', color: '#D7C28D', radiusRatio: 1.0, summary: 'Hidrogen, helium & badai heksagonal' },
    ],
    orbitTexturePath: '/textures/orbit/saturn.jpg',
    detailTexturePath: '/textures/detail/saturn.jpg',
    audioPath: '/audio/saturn.mp3',
    transcript:
      'Saturnus terkenal karena sistem cincin esnya yang megah dan bercahaya, membentang ratusan ribu kilometer namun sangat tipis. Massa jenis rata-rata Saturnus bahkan lebih rendah dari air, menjadikannya planet paling ringan dibandingkan ukurannya di Tata Surya.',
  },
  {
    id: 'uranus',
    order: 7,
    nameId: 'Uranus',
    subtitle: 'Raksasa Es',
    accentColor: '#85BAC2',
    earthDiameterRatio: 4.01,
    telemetry: {
      diameter: '50.724 km',
      distanceFromSun: '2,87 Miliar km',
      surfaceTemp: '-195 °C',
      orbitalPeriod: '84 Tahun',
    },
    fact: 'Uranus berotasi menyamping dengan kemiringan ekstrem 97,8°, membuatnya tampak seolah menggelinding mengelilingi Matahari.',
    visual: {
      orbitVisualRadius: 0.058,
      orbitDistance: 1.1,
      orbitSpeed: 0.16,
      rotationSpeed: -0.62,
      axialTiltDeg: 97.77,
      hasRings: true,
      ringInnerRatio: 1.45,
      ringOuterRatio: 1.82,
      ringColor: '#85BAC2',
      initialAngle: 2.8,
    },
    layers: [
      { name: 'Inti Silikat-Besi', color: '#B5ADA1', radiusRatio: 0.24, summary: 'Inti batuan kecil bertekanan tinggi' },
      { name: 'Mantel Es Panas', color: '#4E8E9E', radiusRatio: 0.8, summary: 'Fluida air, amonia, dan metana' },
      { name: 'Atmosfer Metana', color: '#85BAC2', radiusRatio: 1.0, summary: 'Gas metana pemberi rona biru pucat' },
    ],
    orbitTexturePath: '/textures/orbit/uranus.jpg',
    detailTexturePath: '/textures/detail/uranus.jpg',
    audioPath: '/audio/uranus.mp3',
    transcript:
      'Uranus adalah raksasa es berwarna biru pucat akibat gas metana di atmosfer atasnya yang menyerap cahaya merah. Kemiringan sumbunya hampir sembilan puluh delapan derajat, sehingga planet ini berputar menyamping dengan musim ekstrem selama puluhan tahun.',
  },
  {
    id: 'neptune',
    order: 8,
    nameId: 'Neptunus',
    subtitle: 'Raksasa Es Terluar',
    accentColor: '#5078B8',
    earthDiameterRatio: 3.88,
    telemetry: {
      diameter: '49.244 km',
      distanceFromSun: '4,50 Miliar km',
      surfaceTemp: '-200 °C',
      orbitalPeriod: '164,8 Tahun',
    },
    fact: 'Neptunus diterpa angin supersonik tercepat di Tata Surya hingga 2.100 km/jam dan menjadi planet pertama yang ditemukan lewat perhitungan matematika.',
    visual: {
      orbitVisualRadius: 0.056,
      orbitDistance: 1.26,
      orbitSpeed: 0.12,
      rotationSpeed: 0.66,
      axialTiltDeg: 28.32,
      initialAngle: 5.7,
    },
    layers: [
      { name: 'Inti Batuan-Es', color: '#A5A3A0', radiusRatio: 0.28, summary: 'Inti padat bermassa ~1,2× Bumi' },
      { name: 'Mantel Air-Amonia', color: '#355B96', radiusRatio: 0.82, summary: 'Lautan ionik panas bertekanan tinggi' },
      { name: 'Atmosfer Badai', color: '#5078B8', radiusRatio: 1.0, summary: 'Angin supersonik hingga 2.100 km/jam' },
    ],
    orbitTexturePath: '/textures/orbit/neptune.jpg',
    detailTexturePath: '/textures/detail/neptune.jpg',
    audioPath: '/audio/neptune.mp3',
    transcript:
      'Neptunus adalah planet terjauh dari Matahari yang ditemukan pertama kali bukan dari teleskop, melainkan melalui perhitungan gravitasi matematika. Di balik awan birunya yang dalam berembus angin supersonik tercepat di seluruh Tata Surya, melampaui dua ribu kilometer per jam.',
  },
  {
    id: 'pluto',
    order: 9,
    nameId: 'Pluto',
    subtitle: 'Planet Kerdil · Sabuk Kuiper',
    accentColor: '#C4B3A2',
    earthDiameterRatio: 0.19,
    telemetry: {
      diameter: '2.377 km',
      distanceFromSun: '5,91 Miliar km',
      surfaceTemp: '-229 °C',
      orbitalPeriod: '248 Tahun',
    },
    fact: 'Planet kerdil ikonik di Sabuk Kuiper yang memiliki dataran es nitrogen berbentuk hati bernama Tombaugh Regio serta lintasan orbit lonjong miring.',
    visual: {
      orbitVisualRadius: 0.026,
      orbitDistance: 1.44,
      orbitSpeed: 0.085,
      rotationSpeed: -0.24,
      axialTiltDeg: 119.6,
      initialAngle: 0.95,
    },
    layers: [
      { name: 'Inti Batuan Silikat', color: '#8A7B70', radiusRatio: 0.68, summary: '~70% diameter · Batuan padat purba' },
      { name: 'Mantel Es Air', color: '#7D9DB5', radiusRatio: 0.94, summary: 'Lapisan es air tebal & lautan bawah permukaan' },
      { name: 'Kerak Es Nitrogen', color: '#D8C8B8', radiusRatio: 1.0, summary: 'Es nitrogen, metana & dataran Tombaugh Regio' },
    ],
    orbitTexturePath: '/textures/orbit/pluto.jpg',
    detailTexturePath: '/textures/detail/pluto.jpg',
    audioPath: '/audio/pluto.mp3',
    transcript:
      'Pluto adalah planet kerdil paling terkenal di Sabuk Kuiper pada tepian Tata Surya yang bersuhu minus dua ratus dua puluh sembilan derajat Celsius. Permukaannya dihiasi dataran es nitrogen berbentuk hati bernama Tombaugh Regio dan butuh dua ratus empat puluh delapan tahun untuk satu kali mengelilingi Matahari.',
  },
] as const;

const BODY_MAP = new Map<CelestialBodyId, CelestialBody>(
  CELESTIAL_BODIES.map((body) => [body.id, body])
);

export function getBodyById(id: CelestialBodyId): CelestialBody {
  const found = BODY_MAP.get(id);
  if (!found) {
    throw new Error(`Unknown celestial body: ${id}`);
  }
  return found;
}
