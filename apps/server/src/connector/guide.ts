import { z } from "zod";

export const instructions = (studio: boolean, mixing: boolean) =>
  [
    "Runo makes songs with AI models and has a multitrack studio in the browser. You act as the signed in person, with their library and their limits.",
    "",
    "Making songs: create_song, cover_song, mashup_songs and rework_song start a job and return at once. Call wait_for with the job id until it is done, then give the person the title and the listen or page link. Ask what they want before making many versions, songs take time on a shared graphics card. Describe sounds in words, never with artist names.",
    "Lyrics: put section tags like [Verse 1] and [Chorus] on their own lines. Write them yourself, or use write_lyrics.",
    "Ids come from search_songs, get_song and list_library. Never make one up.",
    ...(studio
      ? [
          "",
          "Studio: a project has tracks (audio, instrument, drums, sampler), tracks have clips, and clips hold audio, notes or a drum pattern. Every place on the timeline is in beats from 0, so with 4 beats a bar, bar 5 starts at beat 16. studio_get shows a project, studio_catalog lists the effects, instruments, drum sounds, presets and their ranges: look there before using a name.",
          "To compose from scratch use studio_create and studio_add_tracks, which take whole tracks with their clips, notes, patterns and effects in one call. To work on an existing song use studio_open_song, then studio_split_stems for separate parts.",
          "Edits show up right away in an open Studio tab and can be undone with studio_undo. After mixing, call studio_check_mix to hear about loudness, clipping and balance, then studio_export to get a file or save the mix to the library.",
          ...(mixing ? ["Before you mix, master, remix or work on how a vocal sounds, read studio_mixing_guide: working-method-for-ai first, then the topics that fit the job."] : []),
        ]
      : []),
    "",
    "Deleting forever, sharing publicly and importing from outside need the person's clear yes.",
  ].join("\n");

const say = (text: string) => ({ messages: [{ role: "user" as const, content: { type: "text" as const, text } }] });

export const prompts = [
  {
    name: "make_a_song",
    title: "Make a song",
    description: "Write and make a new song together",
    studio: false,
    args: { about: z.string().describe("What the song is about"), sound: z.string().optional().describe("How it should sound") },
    build: (a: Record<string, string | undefined>) => say(`Help me make a song about ${a.about ?? "something you pick"}${a.sound ? `, sounding like: ${a.sound}` : ""}. Suggest styles and lyrics first and let me change them. When I say yes, make it in Runo, wait for it, and give me the links.`),
  },
  {
    name: "cover_a_song",
    title: "Cover a song",
    description: "Turn a song from the library into another style",
    studio: false,
    args: { song: z.string().describe("The song's title"), style: z.string().optional().describe("The new style") },
    build: (a: Record<string, string | undefined>) => say(`Find "${a.song ?? ""}" in my Runo library and cover it${a.style ? ` as ${a.style}` : " in a style that would surprise me, suggest three first"}. Keep the original tune and words. Wait for it and give me the links.`),
  },
  {
    name: "compose_in_studio",
    title: "Compose in Studio",
    description: "Build a full arrangement from notes and drum patterns",
    studio: true,
    args: { idea: z.string().describe("The kind of track you want") },
    build: (a: Record<string, string | undefined>) => say(`Compose a full track in Runo Studio: ${a.idea ?? ""}. Look at the catalog first, plan the sections, key and tempo, then build drums, bass, chords and a melody with real variation between sections. Mix it, check the mix, fix what the check finds, and give me the project link.`),
  },
  {
    name: "mix_and_master",
    title: "Mix and master a project",
    description: "Balance, clean up and master a Studio project",
    studio: true,
    args: { project: z.string().describe("The project's name") },
    build: (a: Record<string, string | undefined>) => say(`Mix and master my Runo Studio project "${a.project ?? ""}". Read the mixing guide's working method, then check the mix and tell me what you hear in the numbers. Fix levels, panning, tone and dynamics track by track, pick a master, then check again. Tell me what you changed in plain words.`),
  },
];
