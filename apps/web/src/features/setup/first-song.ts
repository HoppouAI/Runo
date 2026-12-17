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
    styles: "funky disco, short jingle, slap bass, tight horn stabs, four on the floor, male vocals, groovy, 118 bpm",
    lyrics: "[Verse]\nCoffee's cold and the cursor's blinking\nHummed a bassline I couldn't stop thinking\nGave it to Runo, gave it a name\nNow the kitchen don't feel the same\n\n[Chorus]\nOut the speakers, down the hall\nBass is shaking pictures on the wall\nOut the speakers, one more time\nRuno, run that groove of mine\n\n[Outro]\nRun that groove of mine",
  },
  {
    title: "Hello World",
    styles: "japanese city pop, short jingle, glossy electric piano, slap bass, bright brass section, smooth female vocals, warm 80s production, 112 bpm",
    lyrics: (now) =>
      `[Verse]\n${now.toLocaleDateString("en-US", { weekday: "long" })} ${partOfDay(now)}, ${spokenTime(now)}\nWindow open, the city humming low\nI typed a feeling into Runo\nAnd it played it back real slow\n\n[Chorus]\nHello world, it's me again\nSame old room and a different tune\nHello world, don't hang up yet\nI've got something for you soon\n\n[Outro]\nHello world`,
  },
  {
    title: "Lift Off",
    styles: "melodic festival edm, short jingle, euphoric supersaw chords, big future bass drop, female vocal chops, sidechained pads, 128 bpm",
    lyrics: "[Verse]\nHands up on the barrier rail\nEvery light in the field goes pale\nRuno counts us in from four\n\n[Pre-Chorus]\nHold your breath\n\n[Chorus]\nAnd we lift off\nLike the ground forgot our names\nWe lift off\nNothing after this the same\n\n[Drop]\n\n[Outro]\nLift off",
  },
  {
    title: "Last Train",
    styles: "uk garage, short jingle, 2 step shuffled drums, chopped vocal samples, warm sub bass, organ stabs, smooth male vocals, 132 bpm",
    lyrics: "[Verse]\nLast train home and I missed it again\nHeadphones on with a two step in my head\nRuno playing back what I made today\n\n[Chorus]\nLast train, let it go\nI'll walk it home to the radio\nLast train, let it run\nI've got a song and the night's not done\n\n[Outro]\nLet it run",
  },
  {
    title: "Run It Back",
    styles: "hard trap, short jingle, booming 808 slides, rapid hi hat rolls, dark bell melody, confident melodic rap vocals, 145 bpm",
    lyrics: "[Verse]\nStarted with a hum in the passenger seat\nRuno put some weight on it, gave it a beat\n\n[Chorus]\nRun it back, let it knock\nRattle all the windows on the block\nRun it back, one more time\nEvery bar of it is mine\n\n[Outro]\nRun it back",
  },
  {
    title: "Overpass",
    styles: "liquid drum and bass, short jingle, rolling breakbeats, deep reese bass, lush pads, airy female vocals, rainy night, 174 bpm",
    lyrics: "[Verse]\nRain on the overpass, headlights in a line\nRuno in my headphones keeping time\n\n[Chorus]\nAnd it rolls, and it rolls\nLike a river under the city\nAnd it rolls, and it rolls\nCarry me home\n\n[Outro]\nCarry me home",
  },
  {
    title: "Neon Drive",
    styles: "synthwave, short jingle, retro 80s synth bass, gated reverb drums, shimmering arpeggios, male vocals, night drive, 105 bpm",
    lyrics: "[Verse]\nDashboard glow on an empty road\nEvery mile marker counting slow\nRuno on the stereo, windows down\nLeaving the lights of a sleeping town\n\n[Chorus]\nNeon drive\nChrome and heat and summer air\nNeon drive\nTake me anywhere\n\n[Outro]\nNeon drive",
  },
  {
    title: "Midnight Render",
    styles: "lofi hip hop, short jingle, dusty piano chords, vinyl crackle, laid back boom bap drums, soft female vocals, 85 bpm",
    lyrics: "[Verse]\nTea gone cold beside the keys\nRain keeps time against the trees\nRuno hums the chords back to me\n\n[Chorus]\nMidnight render, take your time\nNobody's waiting on this rhyme\nMidnight render, soft and low\nLet the good ones finish slow\n\n[Outro]\nSoft and low",
  },
  {
    title: "Press Play",
    styles: "synth pop, short jingle, bright analog synths, punchy drums, catchy hook, female vocals, 120 bpm",
    lyrics: "[Verse]\nFresh install and the fans start spinning\nOne line down, that's a beginning\nRuno fills in the rest of the room\n\n[Chorus]\nPress play\nAnd the bedroom turns into a stage\nPress play\nLittle song on a blank page\n\n[Outro]\nPress play",
  },
  {
    title: "Garage Door",
    styles: "indie rock, short jingle, jangly electric guitars, live drums, handclaps, gang vocals, scrappy and bright, 140 bpm",
    lyrics: "[Verse]\nBorrowed amp and a cable that hums\nRuno counting the band in on drums\n\n[Chorus]\nHey, hey, leave the garage door wide\nLet the whole street hear it from outside\nHey, hey, play it through\nSomething old made something new\n\n[Outro]\nHey, hey",
  },
];

export function prefillFirstSong() {
  const pick = jingles[Math.floor(Math.random() * jingles.length)]!;
  const lyrics = typeof pick.lyrics === "string" ? pick.lyrics : pick.lyrics(new Date());
  useCreateStore.getState().set({ mode: "advanced", title: pick.title, styles: pick.styles, lyrics: `[Intro]\n\n${lyrics}`, instrumental: false, audio: null, reference: null, voiceId: null });
}
