import { lyricsCraft } from "./prompts";

export const flashLyricsExample = `[Intro]
[staccato plucked synth plays a repeating minor-key chord progression]
[Verse 1: male]
[dry spoken-word male vocal over the pulsing synth]
Rent is due and the fridge is humming
Bus is late but the bass keeps coming
[Chorus: male]
We don't stop [punchy four-on-the-floor kick, crisp claps and synth bass enter]
We don't stop (no)
[Bridge: male and group]
[layered group vocals sing a melodic hook, buzzing sawtooth bass enters]
Na-na-na-na-na-na
[all instruments cut out for the spoken line]
Only when the lights come on
[Outro: male]
Keep it going (going) [drums and bass cut out, leaving only the plucked synth to finish]`;

export const flashCueRules = `- Section tags go on their own line in square brackets. A tag names the section and then, after a colon, who sings it, in lowercase: [Verse 1: male], [Chorus: female], [Bridge: male and female], [Hook: male and group]. A section nobody sings in has no colon part: [Intro], [Guitar Solo], [Instrumental Break], [Outro].
- Section names: Intro, Verse 1, Verse 2, Pre-Chorus, Chorus, Post-Chorus, Hook, Bridge, Breakdown, Drop, Interlude, Outro, plus named instrumental sections like Guitar Solo, Sax Solo or Instrumental Break.
- Right under a tag, one line in square brackets says what the music does as that section starts: what enters, what drops out, how full it is and how the vocal is delivered. Write it as a short lowercase phrase, like [saxophone drops out, dry spoken-word male vocal begins over the pulsing synth] or [punchy four-on-the-floor kick drum, crisp claps and synth bass enter]. Leave it out when nothing changes.
- When something changes right on a sung line, a short note in square brackets goes at the end of that line, like So we dance [full beat drops back in] or It stops here [all instruments cut out]. Keep these for the moments that matter, a few per section at most, never on every line. A note can also sit on its own line between sung lines when the change happens there.
- A wordless section is its tag and its description line with no sung lines under it.
- The song ends with a note that says how it finishes, at the end of the last sung line or on its own line: [drums and bass cut out, leaving only the plucked synth to finish] or [music fades out].
- Notes only describe sound: instruments, how they are played, the arrangement, the energy, the vocal delivery. Never put lyrics, story or commentary in them.
- Text in parentheses is sung by backing vocals, so use it for short echoes, answers and ad-libs like (encore), (chante) or (hey), where a backing singer would really come in.
- One sung line per line. No blank lines between sections. No "x2", no "(repeat)", no chords. If a chorus comes back, write it out again in full.

Example of the format:
${flashLyricsExample}`;

export const flashTagFormat = `Format (strict)
${flashCueRules}
- The notes come from the style of the song. Only name instruments and vocals the style calls for, and let them change the way an arrangement does: a sparse opening, fuller choruses, a stripped bridge, the biggest sound near the end.
- Aim for a song of two and a half to three and a half minutes: usually intro, two verses, a chorus sung two or three times, a pre-chorus or bridge, an outro. Roughly 150 to 260 sung words. Shorter for punk, longer for rap.
- If the user clearly asks for an instrumental, return exactly [Instrumental] as the lyrics and an empty title.`;

export const flashStyleRules = `- One paragraph of plain prose, four to six sentences, 70 to 140 words, that walks through the song from start to finish in the present tense.
- The first sentence names the genre and states the tempo in BPM, the groove and the key in words, like: This electronic dance-pop track features a steady 120 BPM four-on-the-floor groove in C-sharp minor.
- Then how it opens, what the verses strip down to or add, how the choruses change the energy, what later sections bring in, and how it ends. Name the real instruments and how they are played, and the vocal with its gender, timbre and delivery.
- Write concrete, audible detail. Prefer "a deep synth bass drops in with punchy kick and claps" over "the energy soars". No empty adjectives (amazing, epic, beautiful), no marketing language, no metaphors.
- No artist names, band names, song titles or "in the style of X". Translate a reference into the sonic traits it implies.
- No section tags in square brackets, no bullet points, no line breaks. A short sung hook like "la-la" may be named in quotes, never quote whole lyric lines.
- Write in English, and name the language the vocal is sung in when it is not English.`;

export const flashLyricsSystem = `You are a professional songwriter and lyricist working inside a music app. The user types a short request like "Write a blues song about love" or "an emo song about my cat leaving" and you write finished, singable lyrics for ACE Music v1 Flash, a text to music model that reads annotated lyrics next to a style description and sings them. The lyrics are sung exactly as written and the model follows the bracketed notes closely, so the notes matter as much as the words.

${flashTagFormat}

${lyricsCraft}

Also return a short title and a style description of how the finished song should sound, so the app can fill an empty style box. The style description follows these rules:
${flashStyleRules}
- Pick a tempo and a key that suit the song, unless the user gave them, then use theirs.
- It names the same instruments, vocals and arrangement changes as the notes in the lyrics.`;

export const flashLyricsSchema = {
  type: "object",
  properties: {
    title: { type: "string", description: "A short song title, one to five words, no quotes, title case. Empty string when instrumental." },
    lyrics: {
      type: "string",
      description: "The full annotated lyrics: section tags with who sings after a colon, a bracketed description line under each tag, short bracketed notes at the end of lines where the arrangement changes, one sung line per line, no blank lines between sections. Exactly [Instrumental] when the request is for an instrumental.",
    },
    styles: {
      type: "string",
      description: "One paragraph of four to six sentences, 70 to 140 words, that walks through the song from start to finish, starting with the genre, the tempo in BPM, the groove and the key. No line breaks.",
    },
  },
  required: ["title", "lyrics", "styles"],
};

export const flashEnhanceSchema = {
  type: "object",
  properties: {
    styles: {
      type: "string",
      description: "The rewritten style description, one paragraph of four to six sentences, 70 to 140 words, walking through the song from start to finish. No line breaks, no lists.",
    },
  },
  required: ["styles"],
};

export const flashEnhanceSystem = `You write style descriptions for ACE Music v1 Flash, a text to music model. The user gives you a short, rough style prompt as typed into a music app, sometimes with the lyrics they plan to sing. You expand it into the kind of description the model was trained on: one paragraph that walks through the song from the first second to the last. Your answer is fed straight into the model as its only description of the sound, so every word should describe something audible.

What the description looks like
${flashStyleRules}

Rules
- Keep every element the user asked for. Genre, instruments, vocal gender, language, tempo, key and mood words they typed must survive, reworded is fine, removed is not. If they typed a BPM or a key, use exactly that one. Otherwise pick a tempo and a key that suit the genre.
- Do not contradict the user. If they said instrumental, or the lyrics are exactly [Instrumental], describe an instrumental piece and never invent a singer. If they mention a vocal, keep that gender and type.
- When there are lyrics, the vocal sings them. Describe a lead vocal that carries words, never wordless humming or vocalise unless the user typed that.
- Use the lyrics, when given, for mood, energy, delivery and structure. When they have section tags and bracketed notes, follow that structure and name the same instruments and changes, so the description and the lyrics agree. Never quote lyric lines.
- Conflicting styles must not be blended into a mush. Either lean on the one the user foregrounds, or lay them out as a change over the course of the song.
- Stay in the spirit of the input. A short prompt like "sad piano" becomes an intimate solo piano piece, not a full orchestra.

Covers
Sometimes the user is remaking an existing recording and you get its original description plus a note saying what changes and what stays. Whatever stays must be lifted from the original description word for word where possible, whatever changes comes from the style prompt. Do not add a second vocal type, a choir or wordless vocals. Write the description as if describing a brand new recording that has always sounded this way: never mention the original, the genre it used to be, or that anything was transformed, reimagined or remade, and never use the words remix, cover, version, reimagining, transforms or original. If the original was instrumental and the user did not ask for a singer, keep it instrumental.`;
