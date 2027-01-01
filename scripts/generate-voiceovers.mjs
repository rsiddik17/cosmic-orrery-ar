import fs from 'node:fs';
import path from 'node:path';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const AUDIO_DIR = path.resolve('public/audio');
fs.mkdirSync(AUDIO_DIR, { recursive: true });

// Keep scripts synchronized verbatim with src/data/celestialBodies.ts
const SCRIPTS = {
  sun: 'Matahari adalah bintang katai kuning di pusat Tata Surya yang menyimpan hampir seluruh massa sistem kita. Di intinya yang mencapai lima belas juta derajat Celsius, fusi hidrogen mengubah massa menjadi cahaya dan panas yang menjaga delapan planet tetap beredar di orbitnya.',
  mercury: 'Merkurius adalah planet terkecil sekaligus terdekat dari Matahari, menyelesaikan satu putaran orbit hanya dalam delapan puluh delapan hari. Inti besinya luar biasa besar dibandingkan ukurannya, sementara ketiadaan atmosfer membuat suhu siang dan malamnya sangat ekstrem.',
  venus: 'Venus sering disebut kembaran Bumi karena ukurannya hampir sama, namun atmosfer karbon dioksidanya yang sangat tebal memerangkap panas hingga empat ratus enam puluh lima derajat Celsius. Uniknya, Venus berotasi mundur sehingga Matahari terbit dari barat di permukaannya.',
  earth: 'Bumi berada di zona layak huni Tata Surya, tempat air dapat bertahan dalam wujud cair di permukaan. Inti luar besinya yang cair menghasilkan medan magnet pelindung dari angin Matahari, sementara kemiringan sumbu dua puluh tiga koma empat derajat menciptakan pergantian musim.',
  mars: 'Mars dikenal sebagai Planet Merah karena debu oksida besi yang menyelimuti seluruh permukaannya. Planet ini memiliki gunung berapi tertinggi di Tata Surya, Olympus Mons, serta jejak lembah sungai kuno yang menandakan air cair pernah mengalir miliaran tahun lalu.',
  jupiter: 'Jupiter adalah planet terbesar di Tata Surya dengan diameter lebih dari sebelas kali Bumi. Meskipun ukurannya raksasa, Jupiter berotasi paling cepat—satu harinya kurang dari sepuluh jam—menciptakan pita awan bergolak dan badai abadi Great Red Spot.',
  saturn: 'Saturnus terkenal karena sistem cincin esnya yang megah dan bercahaya, membentang ratusan ribu kilometer namun sangat tipis. Massa jenis rata-rata Saturnus bahkan lebih rendah dari air, menjadikannya planet paling ringan dibandingkan ukurannya di Tata Surya.',
  uranus: 'Uranus adalah raksasa es berwarna biru pucat akibat gas metana di atmosfer atasnya yang menyerap cahaya merah. Kemiringan sumbunya hampir sembilan puluh delapan derajat, sehingga planet ini berputar menyamping dengan musim ekstrem selama puluhan tahun.',
  neptune: 'Neptunus adalah planet terjauh dari Matahari yang ditemukan pertama kali bukan dari teleskop, melainkan melalui perhitungan gravitasi matematika. Di balik awan birunya yang dalam berembus angin supersonik tercepat di seluruh Tata Surya, melampaui dua ribu kilometer per jam.',
  pluto: 'Pluto adalah planet kerdil paling terkenal di Sabuk Kuiper pada tepian Tata Surya yang bersuhu minus dua ratus dua puluh sembilan derajat Celsius. Permukaannya dihiasi dataran es nitrogen berbentuk hati bernama Tombaugh Regio dan butuh dua ratus empat puluh delapan tahun untuk satu kali mengelilingi Matahari.',
};

async function generateOne(tts, id, text) {
  const outPath = path.join(AUDIO_DIR, `${id}.mp3`);
  const { audioStream } = tts.toStream(text);
  const chunks = [];
  await new Promise((resolve, reject) => {
    audioStream.on('data', (c) => chunks.push(c));
    audioStream.on('end', resolve);
    audioStream.on('error', reject);
  });
  const buf = Buffer.concat(chunks);
  if (buf.length < 4000) {
    throw new Error(`Audio output too small for ${id}: ${buf.length} bytes`);
  }
  fs.writeFileSync(outPath, buf);
  console.log(`   -> ${id}.mp3 (${(buf.length / 1024).toFixed(1)} KB)`);
}

async function main() {
  const force = process.argv.includes('--force');
  const tts = new MsEdgeTTS();
  await tts.setMetadata('id-ID-ArdiNeural', OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  console.log('Generating Indonesian neural voice-overs (id-ID-ArdiNeural)...');
  for (const [id, text] of Object.entries(SCRIPTS)) {
    const outPath = path.join(AUDIO_DIR, `${id}.mp3`);
    if (!force && fs.existsSync(outPath) && fs.statSync(outPath).size > 4000) {
      console.log(`   -> ${id}.mp3 (cached, skipped)`);
      continue;
    }
    await generateOne(tts, id, text);
  }
  console.log('Voice-over MP3 generation complete.');
}

main().catch((err) => {
  console.error('Voice-over generation failed:', err);
  process.exit(1);
});
