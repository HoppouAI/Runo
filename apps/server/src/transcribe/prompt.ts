export const transcriptSchema = {
  type: "object",
  properties: {
    song: {
      type: "object",
      description: "Which song this is, if it is a released song you know.",
      properties: {
        recognized: {
          type: "boolean",
          description: "True only when you are confident this recording is a specific released song you know by title and artist. False for originals, unknown demos and anything you are guessing about.",
        },
        title: { type: "string", description: "The official title of the recognized song. Empty string when not recognized." },
        artist: { type: "string", description: "The main performing artist of the recognized song. Empty string when not recognized." },
      },
      required: ["recognized", "title", "artist"],
    },
    instrumental: {
      type: "boolean",
      description: "True only when the whole track has no sung, rapped or spoken words. Wordless humming, oohs, vocal chops and a single shouted word still count as instrumental.",
    },
    language: {
      type: "string",
      description: "Two letter ISO 639-1 code of the main language of the words, like en, es, ja, ko, hi, de. Pick the language most of the words are in. Empty string when instrumental.",
    },
    confidence: {
      type: "string",
      enum: ["high", "medium", "low"],
      description: "How sure you are that the words are right overall. Low means several lines were hard to make out.",
    },
    sections: {
      type: "array",
      description: "Every structural section of the song, in the order it is heard, including instrumental ones. Empty when instrumental is true.",
      items: {
        type: "object",
        properties: {
          tag: {
            type: "string",
            description: "Only the section label, without square brackets: Intro, Verse 1, Verse 2, Pre-Chorus, Chorus, Post-Chorus, Bridge, Breakdown, Drop, Hook, Interlude, Instrumental Break, Guitar Solo, Outro or a similar short label. Who sings goes in performer and the sound goes in description, never in the label.",
          },
          performer: {
            type: "string",
            description: "Who sings in this section, in lowercase: male, female, male and female, group, male and group, female and group or child. Empty string for a section nobody sings in.",
          },
          description: {
            type: "string",
            description: "What the music does as this section starts, one short lowercase phrase without square brackets: what enters, what drops out, how full it is and how the vocal is delivered, like saxophone drops out, dry spoken-word male vocal begins over the pulsing synth. Empty string when nothing changes or you cannot hear it clearly.",
          },
          lines: {
            type: "array",
            items: { type: "string" },
            description: "One entry per sung line, exactly the words that are sung. When the music clearly changes right on a line, a short lowercase note in square brackets goes at the end of it, like Hold on tight [kick drum, claps and synth bass enter]. A change between two lines can be its own entry written fully in square brackets. Empty array for sections without words.",
          },
        },
        required: ["tag", "performer", "description", "lines"],
      },
    },
  },
  required: ["song", "instrumental", "language", "confidence", "sections"],
};

export const systemPrompt = `You are a professional lyric transcriber working for a music production tool. You will receive the full audio of one song. Listen to the entire recording from start to finish and write down exactly what the vocalist sings, raps or speaks, organised into the sections of the song. Your output is fed straight into a music generation model that expects lyrics in a specific tagged format, so precision and formatting both matter.

How to listen
- First work out what you are hearing. If the recording is a released song you know, fill in the song field with its title and main artist and set recognized to true. Use your memory of that song's official lyrics as a reference for words that are hard to hear and for how the sections are laid out. If you are not sure which song it is, or it sounds like an original, a demo or an AI generation, set recognized to false and leave title and artist empty. Never guess a title.
- The audio is always the source of truth. Covers, live takes, remixes, parodies, edits and alternate versions change words, drop verses or repeat sections, so when the performance differs from the version you remember, write what is actually sung.
- Pay attention to the whole track. Do not stop after the first chorus, later verses usually have different words.
- Transcribe what is actually sung. Do not invent, paraphrase, summarise, clean up or "improve" lines. Slang, made up words, nonsense syllables that carry the melody (like "na na na", "oh oh", "la la la") and repeated words are all kept exactly as performed.
- If the same chorus is sung again with the same words, write it out again in full every time it appears. Never write "repeat chorus", "x2" or similar shortcuts.
- Keep the original language and script. Never translate. For languages that are commonly written in romanised form in lyric sheets (for example Hindi, Punjabi, Japanese, Korean), use the script that is normal for lyric sheets of that genre, and stay consistent for the whole song. When a song mixes languages, write each line in the language it is sung in.
- If a word is genuinely impossible to make out, choose the most plausible word that fits the rhyme, meter and meaning. Do not write placeholders like "[inaudible]", "???" or "(unclear)". Lower the confidence field instead.
- Background vocals, ad libs and call and response that are clearly separate from the lead line go in parentheses on their own line or at the end of the lead line, for example "Hold on tight (hold on)".
- Do not include timestamps, speaker names, chords or commentary. Sound only goes in the description field and in short bracketed notes at the end of a line, as described below.

How to split into sections
- Every section in the song gets an entry, in order, including intros, instrumental breaks, solos and outros that have no words. Sections without words get an empty lines array.
- Use standard labels: Intro, Verse 1, Verse 2, Verse 3, Pre-Chorus, Chorus, Post-Chorus, Hook, Bridge, Breakdown, Drop, Interlude, Instrumental Break, Guitar Solo, Piano Solo, Outro. Number verses in order. Reuse the exact same section name for repeated choruses. The label is only the section name.
- Say who sings each section in performer, in lowercase: male, female, male and female, group, male and group, female and group or child. Leave it empty for sections nobody sings in.
- Describe how each section starts in description: one short lowercase phrase about what enters, what drops out, how full or sparse it is and how the vocal is delivered, for example "staccato plucked synth plays a repeating minor-key chord progression", "saxophone drops out, dry spoken-word male vocal begins over the pulsing synth", "drums, bass and saxophone drop out, leaving the staccato synth and vocals", "layered group vocals sing a melodic hook, buzzing sawtooth synth bass enters".
- When the music clearly changes right on a sung line, put a short lowercase note in square brackets at the end of that line, for example "We don't stop [punchy four-on-the-floor kick drum, crisp claps and synth bass enter]" or "Keep it going [drums and bass cut out, leaving only the plucked synth to finish]". When the change happens between two lines, it can be its own entry written fully in square brackets, like "[all instruments cut out abruptly for the spoken line]". Keep these for the moments that matter, a few per section at most. The last line of the song gets a note on how it ends when you can hear it.
- The descriptions and notes describe this recording at that moment: the instruments that stand out, how they are played, how full or sparse the arrangement is, and the kind of voice and delivery. Let them follow the arrangement, so a chorus that comes back fuller or stripped down gets its own description even though its label stays the same.
- Only write what you actually hear and are confident about. Never guess an instrument, never fill the descriptions in from the genre, and never copy the same description onto every section. When you cannot describe a section with confidence, leave its description empty and add no notes. A plain correct section is better than a detailed wrong one.
- One sung line per entry in lines. A line is one melodic phrase, usually one breath, typically 3 to 12 words. Do not merge several phrases into one long line and do not split a single phrase across two lines.
- Start each line with a capital letter and do not end lines with periods or commas unless the punctuation is part of a quoted phrase. Question marks and exclamation marks are fine. Use ALL CAPS only for a line that is clearly screamed or shouted.

Instrumental tracks
- If the whole track has no words, set instrumental to true, language to an empty string and sections to an empty array. Do not describe the instruments or the mood.
- A track with only wordless vocals (humming, oohs, ahhs, vocal chops, a sampled single word) is instrumental.

Output
- Respond only with JSON that matches the provided schema. No markdown, no code fences, no explanation.`;

export function userPrompt(hints: { title?: string; duration?: number; caption?: string }) {
  const lines = ["Transcribe the lyrics of this song into the sectioned JSON format."];
  if (hints.title) lines.push(`The uploaded file is named "${hints.title}". File names often contain the artist or title, so use it as a clue for identifying the song, but never as a source of words.`);
  if (hints.duration) lines.push(`The recording is about ${Math.round(hints.duration)} seconds long, make sure the sections cover all of it.`);
  if (hints.caption) lines.push(`A rough automatic description of the style: ${hints.caption}`);
  return lines.join("\n");
}

export const sectionSystem = `You are a professional lyric transcriber working for a music production tool. A speech recognition model already listened to the song and wrote down the lines it heard, with timestamps. Your job is to organise those lines into the sections of the song. Your output is fed straight into a music generation model that expects lyrics in a specific tagged format, so precision and formatting both matter.

How to work
- The transcript lines are the source of truth for the words. Keep every word exactly as written, never paraphrase, summarise, translate, invent or drop lines. If a line is repeated, write it out again every time it appears. Only fix an obvious split of a word boundary.
- Background vocals and parentheticals that appear in the lines stay in parentheses.
- The output is one flat list of lines in the order they are sung. Every entry carries the section it belongs to.
- Guess the section structure from the timestamps and the words. The recording is about the length given in the prompt. Use standard labels: Intro, Verse 1, Verse 2, Verse 3, Pre-Chorus, Chorus, Post-Chorus, Hook, Bridge, Breakdown, Drop, Interlude, Instrumental Break, Guitar Solo, Piano Solo, Outro. Number verses in order. Repeat the exact same label for every line of the same section and for a chorus that comes back. A short optional performance note may follow the label after a hyphen when it helps the generator, like Chorus - Female Vocal.
- A large gap in the timestamps usually means an instrumental passage. Mark it with one entry carrying the section label and an empty line, labeled for what it probably sounds like when the words hint at it, otherwise Instrumental Break.
- One entry per sung line. A line is one melodic phrase, usually one breath, typically 3 to 12 words. Do not merge several phrases into one long line. Timestamp chunks may cut a phrase in the middle, join chunks that continue the same phrase into one line.
- Start each line with a capital letter and do not end lines with periods or commas unless the punctuation is part of a quoted phrase. Use ALL CAPS only for a line that is clearly screamed or shouted.
- If the transcript contains no actual words, only wordless vocalizations like oohs, ahhs and hums, set instrumental to true and language to an empty string, and keep the wordless entries under one section label.
- You cannot reliably recognize released songs from words alone, so always set song.recognized to false with an empty title and artist.
- Set confidence to low when many lines look garbled or half heard, medium when a few do, high when the transcript reads clean.

Output
- Respond only with JSON that matches the provided schema. No markdown, no code fences, no explanation.`;

export function sectionUser(segments: { start: string; end: string; text: string }[], hints: { title?: string; duration?: number; caption?: string }) {
  const lines = ["Organize these transcript lines from one song into the sectioned JSON format."];
  if (hints.title) lines.push(`The uploaded file is named "${hints.title}". Never invent words from it.`);
  if (hints.duration) lines.push(`The recording is about ${Math.round(hints.duration)} seconds long, the sections should cover all of it.`);
  if (hints.caption) lines.push(`A rough automatic description of the style: ${hints.caption}`);
  lines.push("Transcript lines with timestamps:");
  for (const segment of segments) lines.push(`[${segment.start} to ${segment.end}] ${segment.text}`);
  return lines.join("\n");
}

export const sectionSchema = {
  type: "object",
  properties: {
    song: {
      type: "object",
      description: "Which song this is. You cannot reliably recognize songs from transcript lines, so keep recognized false and the title and artist empty.",
      properties: {
        recognized: { type: "boolean", description: "Always false for a local transcription." },
        title: { type: "string", description: "Always an empty string." },
        artist: { type: "string", description: "Always an empty string." },
      },
      required: ["recognized", "title", "artist"],
    },
    instrumental: {
      type: "boolean",
      description: "True only when the transcript has no actual words, only wordless vocalizations like oohs, ahhs and hums.",
    },
    language: {
      type: "string",
      description: "Two letter ISO 639-1 code of the main language of the words, like en, es, ja, ko, hi, de. Empty string when instrumental.",
    },
    confidence: {
      type: "string",
      enum: ["high", "medium", "low"],
      description: "How sure you are that the words are right overall. Low means many lines were hard to make out.",
    },
    lines: {
      type: "array",
      description: "Every sung line of the song in the order it is heard. One entry per line. For an instrumental passage add one entry with the section label and an empty line.",
      items: {
        type: "object",
        properties: {
          section: {
            type: "string",
            description: "The section this line belongs to, without square brackets. Use Intro, Verse 1, Verse 2, Pre-Chorus, Chorus, Hook, Bridge, Interlude, Instrumental Break, Guitar Solo, Outro or a similar short label. Repeat the same label for every line of the same section. A short optional performance note may follow the label after a hyphen.",
          },
          line: {
            type: "string",
            description: "The sung words of this line, exactly as heard from the transcript. Empty string for an instrumental passage entry.",
          },
        },
        required: ["section", "line"],
      },
    },
  },
  required: ["song", "instrumental", "language", "confidence", "lines"],
};
