import { useCreateStore } from "@/features/create/create-store";

type Jingle = { title: string; styles: string; lyrics: string | ((now: Date) => string) };

const hours = ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"];
const pasts = ["", "five past", "ten past", "quarter past", "twenty past", "twenty five past", "half past", "twenty five to", "twenty to", "quarter to", "ten to", "five to"];

function spokenTime(now: Date) {
  const step = Math.round(now.getMinutes() / 5) % 12;
  const carry = Math.round(now.getMinutes() / 5) === 12 || step > 6 ? 1 : 0;
  const hour = (now.getHours() + carry) % 24;
  if (step === 0 && hour === 0) return "midnight";
  if (step === 0 && hour === 12) return "noon";
  const word = hours[hour % 12]!;
  return step === 0 ? `${word} o'clock` : `${pasts[step]} ${word}`;
}

function partOfDay(now: Date) {
  const h = now.getHours();
  return h >= 5 && h < 12 ? "morning" : h >= 12 && h < 17 ? "afternoon" : h >= 17 && h < 21 ? "evening" : "night";
}

const jingles: Jingle[] = [
  {
    title: "Out The Speakers",
    styles: "funky disco jingle, slap bass, tight horn stabs, four on the floor, male vocals, groovy, 118 bpm",
    lyrics: "[Verse]\nGot a beat in my pocket and a tune in my head\nGave it to Runo and it sang it instead\n\n[Chorus]\nOut the speakers, out the speakers\nEvery sound is getting sweeter\nRuno, Runo, here we go\nThat's the first one, now you know\n\n[Outro]\nRuno, now you know",
  },
  {
    title: "Hello World",
    styles: "hyperpop, glitchy bubblegum synths, pitched up female vocals, distorted 808s, bitcrushed drums, chaotic and catchy, 160 bpm",
    lyrics: (now) =>
      `[Verse]\n${now.toLocaleDateString("en-US", { weekday: "long" })} ${partOfDay(now)}, ${spokenTime(now)}, and Runo is on\nPitch me up to the sky in a sugar rush song\n\n[Chorus]\nHello world, glitch it, flip it\nRuno on repeat and I can't quit it\nHello world, turn me up loud\nBubblegum static in a pixel cloud\n\n[Outro]\nHello world, it's Runo`,
  },
  {
    title: "Lift Off",
    styles: "melodic festival EDM, euphoric supersaw chords, big future bass drop, female vocal chops, sidechained pads, uplifting, 128 bpm",
    lyrics: "[Verse]\nClose your eyes and feel it rise\nRuno lights the midnight skies\n\n[Pre-Chorus]\nHold on, hold on\n\n[Chorus]\nWe lift off, we lift off\nRuno, carry me higher\nWe lift off, into the light\nEverything is brighter\n\n[Drop]\n\n[Outro]\nRuno",
  },
  {
    title: "Drift",
    styles: "drift phonk, cowbell melody, heavily distorted 808 bass, memphis style chopped vocals, dark and aggressive, 130 bpm",
    lyrics: "[Verse]\nRuno in the night, low and slow\nSmoke off the tires, watch it go\n\n[Chorus]\nDrift, drift, Runo on the beat\nCowbell ringing down the street\nDrift, drift, never stop\nRun it back and let it drop\n\n[Outro]\nRuno, drift",
  },
  {
    title: "Run It Back",
    styles: "hard trap, booming 808 slides, rapid hi hat rolls, dark bell melody, confident melodic rap vocals, 145 bpm",
    lyrics: "[Verse]\nCooked it up in a minute, now it's hitting different\nRuno on the track and the whole block listening\n\n[Chorus]\nTurn it up, let it knock\n808 rattling the whole block\nRuno, Runo, run it back\nStarted from a single track\n\n[Outro]\nRuno, run it back",
  },
  {
    title: "Rush",
    styles: "liquid drum and bass, rolling breakbeats, deep reese bass, lush pads, ethereal female vocals, night city energy, 174 bpm",
    lyrics: "[Verse]\nCity rain on the window pane\nRuno rolling through my veins\n\n[Chorus]\nFeel the rush, feel the rush\nBreaking through the midnight hush\nRuno, Runo, keep it rolling\nEvery beat is overflowing\n\n[Outro]\nFeel the rush",
  },
  {
    title: "Neon Drive",
    styles: "synthwave jingle, retro 80s synth bass, gated reverb drums, shimmering arpeggios, male vocals, night drive, 105 bpm",
    lyrics: "[Verse]\nCity lights in the rear view glass\nRuno on the stereo as the hours pass\n\n[Chorus]\nNeon drive, neon drive\nRuno brings the night alive\nNeon drive, into the night\nEverything is sounding right\n\n[Outro]\nRuno, neon drive",
  },
  {
    title: "Midnight Render",
    styles: "lofi hip hop jingle, dusty piano chords, vinyl crackle, laid back boom bap drums, soft female vocals, chill, 85 bpm",
    lyrics: "[Verse]\nLate at night with the screen aglow\nHumming along with Runo, soft and slow\n\n[Chorus]\nMidnight render, take your time\nRuno makes it fall in line\nMidnight render, nice and low\nThis is how the good ones go\n\n[Outro]\nNice and low, Runo",
  },
  {
    title: "Press Play",
    styles: "upbeat synth pop jingle, bright analog synths, punchy drums, catchy hook, female vocals, 120 bpm, feel good",
    lyrics: "[Verse]\nFresh install and the fans are spinning\nOpened up Runo, this is the beginning\n\n[Chorus]\nPress play, press play\nRuno made a song today\nPress play, press play\nTurn it up and let it stay\n\n[Outro]\nRuno, press play",
  },
  {
    title: "Brand New Sound",
    styles: "indie rock jingle, jangly electric guitars, live drums, handclaps, gang vocals, energetic, 140 bpm",
    lyrics: "[Verse]\nPlugged it in and the lights came on\nRuno's cooking up a brand new song\n\n[Chorus]\nHey hey, Runo sound\nShake the walls and shake the ground\nHey hey, turn it loud\nPlay it back for the whole crowd\n\n[Outro]\nHey hey, Runo",
  },
];

export function prefillFirstSong() {
  const pick = jingles[Math.floor(Math.random() * jingles.length)]!;
  const lyrics = typeof pick.lyrics === "string" ? pick.lyrics : pick.lyrics(new Date());
  useCreateStore.getState().set({ mode: "advanced", title: pick.title, styles: pick.styles, lyrics: `[Intro]\n\n${lyrics}`, instrumental: false, audio: null, reference: null, voiceId: null });
}
