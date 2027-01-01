import type { CelestialBodyId } from './celestialBodies';

export interface QuizQuestion {
  id: string;
  prompt: string;
  targetBodyId: CelestialBodyId;
  explanation: string;
}

export const QUIZ_QUESTIONS: readonly QuizQuestion[] = [
  {
    id: 'q-sun-mass',
    prompt: 'Benda langit manakah yang menyimpan 99,86% dari seluruh massa Tata Surya?',
    targetBodyId: 'sun',
    explanation: 'Matahari mendominasi hampir seluruh massa Tata Surya lewat gaya gravitasinya.',
  },
  {
    id: 'q-mercury-orbit',
    prompt: 'Planet manakah yang menyelesaikan satu putaran orbit tercepat hanya dalam 88 hari?',
    targetBodyId: 'mercury',
    explanation: 'Merkurius berada paling dekat dengan Matahari sehingga periode orbitnya paling singkat.',
  },
  {
    id: 'q-venus-hottest',
    prompt: 'Planet manakah yang memiliki suhu permukaan terpanas di Tata Surya akibat efek rumah kaca?',
    targetBodyId: 'venus',
    explanation: 'Atmosfer CO2 Venus yang sangat tebal menjebak panas hingga 465 °C.',
  },
  {
    id: 'q-venus-retrograde',
    prompt: 'Planet manakah yang berotasi berlawanan arah sehingga Matahari terbit dari barat?',
    targetBodyId: 'venus',
    explanation: 'Venus mengalami rotasi retrograde dengan kemiringan sumbu 177,4°.',
  },
  {
    id: 'q-earth-water',
    prompt: 'Planet manakah yang 71% permukaannya tertutup air cair di zona layak huni?',
    targetBodyId: 'earth',
    explanation: 'Bumi memiliki tekanan atmosfer dan suhu ideal bagi kestabilan air cair.',
  },
  {
    id: 'q-mars-olympus',
    prompt: 'Planet manakah yang memiliki Olympus Mons, gunung berapi tertinggi di Tata Surya?',
    targetBodyId: 'mars',
    explanation: 'Olympus Mons di Mars menjulang sekitar 21,9 km, hampir tiga kali tinggi Everest.',
  },
  {
    id: 'q-jupiter-storm',
    prompt: 'Planet manakah yang memiliki badai antisiklon raksasa bernama Great Red Spot?',
    targetBodyId: 'jupiter',
    explanation: 'Bintik Merah Raksasa di Jupiter adalah badai lebih lebar dari Bumi yang bertahan berabad-abad.',
  },
  {
    id: 'q-jupiter-largest',
    prompt: 'Planet terbesar manakah yang diameternya mencapai 11,2 kali diameter Bumi?',
    targetBodyId: 'jupiter',
    explanation: 'Jupiter adalah raksasa gas terbesar dengan diameter hampir 140.000 km.',
  },
  {
    id: 'q-saturn-rings',
    prompt: 'Planet manakah yang terkenal dengan sistem cincin es membentang 282.000 km?',
    targetBodyId: 'saturn',
    explanation: 'Cincin Saturnus tersusun atas miliaran bongkahan es dan debu batuan yang memantulkan cahaya.',
  },
  {
    id: 'q-saturn-density',
    prompt: 'Planet raksasa manakah yang massa jenis rata-ratanya lebih ringan daripada air?',
    targetBodyId: 'saturn',
    explanation: 'Saturnus didominasi hidrogen dan helium sehingga massa jenisnya hanya ~0,69 g/cm³.',
  },
  {
    id: 'q-uranus-tilt',
    prompt: 'Planet manakah yang berotasi menyamping dengan kemiringan sumbu ekstrem 97,8°?',
    targetBodyId: 'uranus',
    explanation: 'Kemiringan ekstrem Uranus membuatnya seolah menggelinding sepanjang orbitnya.',
  },
  {
    id: 'q-neptune-wind',
    prompt: 'Planet terluar manakah yang memiliki angin supersonik tercepat hingga 2.100 km/jam?',
    targetBodyId: 'neptune',
    explanation: 'Neptunus memiliki badai atmosfer tercepat di Tata Surya dengan kecepatan supersonik.',
  },
  {
    id: 'q-neptune-math',
    prompt: 'Planet manakah yang pertama kali ditemukan lewat perhitungan matematika sebelum terlihat?',
    targetBodyId: 'neptune',
    explanation: 'Posisi Neptunus diprediksi pada 1846 dari gangguan gravitasi pada orbit Uranus.',
  },
  {
    id: 'q-mercury-core',
    prompt: 'Planet kebumian manakah yang inti besinya mencakup sekitar 85% dari total radiusnya?',
    targetBodyId: 'mercury',
    explanation: 'Merkurius memiliki proporsi inti logam terbesar dibanding planet kebumian lainnya.',
  },
  {
    id: 'q-pluto-heart',
    prompt: 'Planet kerdil terjauh manakah yang memiliki dataran es nitrogen berbentuk hati (Tombaugh Regio)?',
    targetBodyId: 'pluto',
    explanation: 'Pluto di Sabuk Kuiper memiliki dataran terang Tombaugh Regio yang terkenal dari misi New Horizons.',
  },
  {
    id: 'q-pluto-orbit',
    prompt: 'Benda langit terjauh manakah di Tata Surya ini yang membutuhkan 248 tahun untuk satu orbit?',
    targetBodyId: 'pluto',
    explanation: 'Pluto beredar di Sabuk Kuiper sejauh rata-rata 5,91 miliar km dengan periode orbit 248 tahun.',
  },
] as const;

export function selectQuizRound(
  count = 5,
  rng: () => number = Math.random
): QuizQuestion[] {
  const pool = [...QUIZ_QUESTIONS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length));
}

export function getObservatoryRank(score: number, total: number): string {
  const ratio = total > 0 ? score / total : 0;
  if (ratio >= 0.85) return 'Astronom Utama';
  if (ratio >= 0.5) return 'Navigator Orbit';
  return 'Pengamat Pemula';
}
