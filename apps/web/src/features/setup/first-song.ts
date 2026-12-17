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
    title: "Press Play",
    styles: "upbeat synth pop jingle, bright analog synths, punchy drums, catchy hook, female vocals, 120 bpm, feel good",
    lyrics: "[Verse]\nFresh install and the fans are spinning\nOpened up Runo, this is the beginning\n\n[Chorus]\nPress play, press play\nRuno made a song today\nPress play, press play\nTurn it up and let it stay\n\n[Outro]\nRuno, press play",
  },
  {
    title: "Out The Speakers",
    styles: "funky disco jingle, slap bass, tight horn stabs, four on the floor, male vocals, groovy, 118 bpm",
    lyrics: "[Verse]\nGot a beat in my pocket and a tune in my head\nGave it to Runo and it sang it instead\n\n[Chorus]\nOut the speakers, out the speakers\nEvery sound is getting sweeter\nRuno, Runo, here we go\nThat's the first one, now you know\n\n[Outro]\nRuno, now you know",
  },
  {
    title: "Brand New Sound",
    styles: "indie rock jingle, jangly electric guitars, live drums, handclaps, gang vocals, energetic, 140 bpm",
    lyrics: "[Verse]\nPlugged it in and the lights came on\nRuno's cooking up a brand new song\n\n[Chorus]\nHey hey, Runo sound\nShake the walls and shake the ground\nHey hey, turn it loud\nFirst song out, I'm feeling proud\n\n[Outro]\nHey hey, Runo",
  },
  {
    title: "Midnight Render",
    styles: "lofi hip hop jingle, dusty piano chords, vinyl crackle, laid back boom bap drums, soft female vocals, chill, 85 bpm",
    lyrics: "[Verse]\nLate at night with the screen aglow\nHumming along with Runo, soft and slow\n\n[Chorus]\nMidnight render, take your time\nRuno makes it fall in line\nMidnight render, nice and low\nThis is how the good ones go\n\n[Outro]\nNice and low, Runo",
  },
  {
    title: "Wake Up Call",
    styles: "pop punk jingle, distorted power chords, fast drums, shouted chorus, male vocals, high energy, 170 bpm",
    lyrics: "[Verse]\nNo more waiting, no more stalling\nRuno's on and the song is calling\n\n[Chorus]\nThis is my wake up call\nRuno, Runo, give it all\nThis is my wake up call\nSing it loud and let it fall\n\n[Outro]\nRuno, give it all",
  },
  {
    title: "Golden Hour",
    styles: "summer tropical house jingle, steel drums, plucky synths, warm bass, airy female vocals, sunny, 110 bpm",
    lyrics: "[Verse]\nSun is low and the sky is gold\nRuno's got a tune that never gets old\n\n[Chorus]\nGolden hour, turn it up\nPour the music in my cup\nGolden hour, Runo glow\nLet the summer music flow\n\n[Outro]\nRuno glow",
  },
  {
    title: "Neon Drive",
    styles: "synthwave jingle, retro 80s synth bass, gated reverb drums, shimmering arpeggios, male vocals, night drive, 105 bpm",
    lyrics: "[Verse]\nCity lights in the rear view glass\nRuno on the stereo as the hours pass\n\n[Chorus]\nNeon drive, neon drive\nRuno brings the night alive\nNeon drive, into the night\nEverything is sounding right\n\n[Outro]\nRuno, neon drive",
  },
  {
    title: "Little Victory",
    styles: "feel good gospel pop jingle, stomp clap rhythm, piano, big choir backing vocals, female lead, uplifting, 100 bpm",
    lyrics: "[Verse]\nStarted small with a single line\nRuno turned it into something fine\n\n[Chorus]\nLittle victory, oh oh\nClap your hands for Runo\nLittle victory, sing along\nThis is my very first song\n\n[Outro]\nSing along, Runo",
  },
  {
    title: "Bounce",
    styles: "trap jingle, booming 808s, crisp hi hat rolls, catchy melodic rap vocals, dark synth lead, hard hitting, 140 bpm",
    lyrics: "[Verse]\nFirst track up and it's hitting different\nRuno on the beat and the walls are listening\n\n[Chorus]\nMake it bounce, make it bounce\nEvery single beat is gonna count\nRuno, Runo, turn it on\nNow I got my first song done\n\n[Outro]\nRuno, make it bounce",
  },
  {
    title: "Hello World",
    styles: "cheerful acoustic folk jingle, strummed guitar, ukulele, whistling, warm male and female duet, bright, 115 bpm",
    lyrics: (now) => `[Verse]\n${now.toLocaleDateString("en-US", { weekday: "long" })} ${partOfDay(now)}, ${spokenTime(now)}, and Runo is on\nSay hello to my very first song\n\n[Chorus]\nHello world, here I go\nMaking music with Runo\nHello world, la la la\nLook at the song I made, ha ha\n\n[Outro]\nHello world, from Runo`,
  },
];

export function prefillFirstSong() {
  const pick = jingles[Math.floor(Math.random() * jingles.length)]!;
  const lyrics = typeof pick.lyrics === "string" ? pick.lyrics : pick.lyrics(new Date());
  useCreateStore.getState().set({ mode: "advanced", title: pick.title, styles: pick.styles, lyrics: `[Intro]\n\n${lyrics}`, instrumental: false, audio: null, reference: null, voiceId: null });
}
