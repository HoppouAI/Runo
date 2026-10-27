import { Bullets, GuideSection, Note, P, Path, Table, Terms, Ui } from "../guide-ui";

export function SettingsSection() {
  return (
    <>
      <GuideSection title="Two halves" body="Settings is split into Your settings and Server.">
        <P>
          <Ui>Your settings</Ui> is what everyone gets: General, Generation, and Covers and YuE2. They only change your own songs. <Ui>Server</Ui> holds everything that changes the server for everybody, from models and the engine to keys, storage, the site and who can sign in. Only staff see that switch, everyone else just gets their own tabs. Changes save as you go. Rows tagged <Ui>Restarts engine</Ui>, <Ui>Restarts YuE2</Ui> or <Ui>Reconnects</Ui> ask before they apply, because anything rendering at that moment gets cut off.
        </P>
      </GuideSection>

      <GuideSection title="General" body="Defaults for the Create page and for audio you bring in.">
        <Terms
          rows={[
            { term: "Songs per Create", body: "1 to 4 versions per click. Two is the default and the sweet spot for picking a favourite. The Songs row under More Options on Create overrides it for the form." },
            { term: "Lyrics language", body: "Two letter code the composer writes lyrics in when you leave the box empty. Empty means it picks from your prompt." },
            { term: "Extend length", body: "Seconds added by default when you Extend a song, 5 to 300. You can still drag the marker per song." },
            { term: "MP3 quality", body: "128 to 320 kbps for the playback files. The engine hands over lossless audio and the app encodes the MP3 with LAME, so this never changes what the engine renders. Higher is bigger on disk. WAV downloads are always lossless regardless." },
          ]}
        />
      </GuideSection>

      <GuideSection title="Generation" body="Fixed values that override the sliders for every new song you make. Each row has an Auto switch, leave rows on Auto unless you know what you want.">
        <Terms
          rows={[
            { term: "Diffusion steps", body: "Auto uses 8 for Fast models and 50 for Quality and Studio. On covers the number means steps that actually run after Source Retention is applied, so the engine is asked for more than you set. Fast models stop asking at 32, so a high number plus a high Source Retention lands short of what you typed." },
            { term: "Guidance", body: "Prompt adherence for Quality and Studio models. Around 2 to 3 is safe, higher follows the prompt harder but garbles cover vocals fast. Fast models ignore it. Overrides what Style Influence would set." },
            { term: "Shift", body: "Timestep schedule. 3 for Fast, 1 for Quality and Studio. Higher puts more effort into the big picture, lower into details." },
            { term: "Seed", body: "A fixed number makes the same prompt, model and settings reproduce the exact same song. Multi song runs count up from it. Random picks fresh noise every time. A number typed into the Seed row under More Options wins over this." },
            { term: "Temperature", body: "Same thing as Weirdness, as a raw number. 0.85 is the default." },
            { term: "Tag guidance", body: "Same thing as Style Influence for the composer. 2.5 is the default." },
            { term: "Solver", body: "Euler is deterministic and the default. SDE adds a little randomness per step. DPM++ 3M and STORK 4 are higher order solvers that can sound cleaner at low step counts." },
            { term: "Let the composer rewrite the style prompt", body: "On by default. Expands a short Styles line into a richer description before rendering. Turn it off when you want the exact words you typed." },
          ]}
        />
        <Note kind="warning" title="A set value beats every slider">
          Guidance with a number switches off Style Influence for the render, the composer's Temperature and Tag guidance with a number switch off Weirdness and Style Influence for the composer, and Diffusion steps with a number makes Quality and Studio models run that count instead of 50. If songs suddenly sound worse or the sliders seem dead, check here first and flip the rows back to Auto.
        </Note>
      </GuideSection>

      <GuideSection title="Covers and YuE2" body="What covers borrow from the original, and YuE2's defaults for your songs.">
        <Terms
          rows={[
            { term: "Send the original's key", body: "Passes the key detected in the source to the model, shifted if you change the pitch. Covers already follow the source, so this only helps when the detected key is right. A wrong one can pull the ending off key." },
            { term: "Send the original's tempo", body: "Passes the detected BPM and time signature, scaled if you change the tempo." },
            { term: "Cover V2 guidance", body: "Pushes Cover V2 harder toward your styles. 1.5 brings in a bit more of the new instruments while the melody holds, 2 and up can bend the melody and timing. Off is how Cover V2 always worked. The Guidance override on the Generation tab does not touch Cover V2." },
            { term: "Cover V2 style boost", body: "Makes Cover V2 weigh your style words more than the lyrics, so the new instruments come through over the original's. 3 is the most tested, higher is untested. Off is how Cover V2 always worked. It works on top of Cover V2 guidance." },
            { term: "Planning", body: "What YuE2 writes before singing. Melody and chords by default, Melody only is what covers use, No plan goes straight to audio. The Planning and Render Quality rows under More Options override both YuE2 rows for the form." },
            { term: "Render quality", body: "Fast is 16 flow matching steps, Quality is 32. Only the final render phase changes." },
          ]}
        />
      </GuideSection>

      <GuideSection title="Models" body="Server, staff only. Sound model and composer choice, file quality, plus downloads. Covered in detail in the Models section.">
        <P>The selected sound model card is the default on Create. Installed cards are ready, others have a download button. YuE2 is the last card in that grid. The Quality chips under each group pick the file size (Q4_K_M up to BF16, Q8_0 by default) and the cards update their size and installed state to match. The Composer picker below chooses the language model size. The YuE2 parts section at the bottom shows what the second engine needs (model, codec, transcriber, engine) with install state and sizes, and where to put the files since they are not downloadable from the app yet.</P>
      </GuideSection>

      <GuideSection title="Model picker" body="Server, staff only. What the model picker on Create offers.">
        <P>Every installed model has a switch. Turning one off hides it from the picker on Create, it stays installed and Studio tools keep using it. Each one also has a description box that replaces the line under its name in the picker, leave it empty for the default. The preview next to the list shows exactly what people will see.</P>
      </GuideSection>

      <GuideSection title="Engine" body="Server, staff only. The background processes that actually render audio.">
        <Terms
          rows={[
            { term: "Status card", body: "Running and ready, Generating, Starting, Stopped, Not installed or Something went wrong, with Start, Stop and Restart buttons. The chips underneath show the hardware backend, port and how many models are loaded." },
            { term: "Where songs render", body: "This computer is the default, Runo starts its own engine from the bin folder. Another server sends the rendering to an ace-server you started somewhere else, like a second PC or a rented GPU, and leaves the local engine off. Paste its address, for example http://192.168.1.20:8085, and the status card shows Connected once it answers. The Create picker then only lists the sound models that server has, and a LoRA has to sit in the adapters folder on that server too. Progress still shows live, the engine log only shows the connection. Runo has to be able to reach the address itself, so a link that needs a browser sign in will not work. Staff only." },
            { term: "Offload server", body: "A second computer can take the side work so songs keep generating here. On that computer install Runo with its models as usual, then start it with run.bat offload. It prints an address like http://192.168.1.20:8788 and a key, and its own Engine settings show them too with copy buttons. Paste both here under Offload server, then pick what it should take: Encoding and decoding, Song analysis, Lyric sync and Stem separation. Each task only goes there when the offload server has what it needs, like the same decoder or the separation models, and anything else, or everything while it is offline, runs here like before. Offloaded stem splits run in their own lane next to song generation. Windows may ask to let Node through the firewall the first time, allow it on private networks. Staff only." },
            { term: "YuE2 card", body: "The same for the second engine. It stays stopped until the first YuE2 song and keeps its weights loaded afterwards. The chips show the device, port and which of its models are in memory." },
            { term: "Hardware", body: "Auto picks CUDA on Nvidia, Vulkan elsewhere. Force one if Auto guesses wrong. Changing it asks first, then restarts the engines. YuE2 always runs on Vulkan unless CPU is picked." },
            { term: "Decode tile", body: "How much audio the codec turns into sound at once, the last step of every song. Large needs about 9 GB of free video memory, Medium about 4.5, Small about 2.5. Auto is Large except on Vulkan, where it is Medium. Pick a smaller one if the engine dies while the sidebar says Decoding audio, the song itself was already rendered by then." },
            { term: "Model memory", body: "What stays in video memory between songs. Keep what fits, the default, keeps the most recently used models while they fit in about half the card, so back to back songs on the same model skip reloading. Unload after each step uses the least memory and reloads everything every song. Keep everything never unloads and needs a big card. Unless it is on Unload, a YuE2 song stops the ACE-Step engine first so both do not sit in memory together." },
            { term: "Start the engine with Runo", body: "On by default. Off means the engine boots the first time you hit Create instead." },
            { term: "16 step Studio", body: "Runs Studio and XL Studio at 16 steps instead of 50 for everyone. Much faster, may sound rougher. A Diffusion steps override on the Generation tab still wins." },
            { term: "YuE2 Compact memory", body: "Stores YuE2's working memory in a smaller format, halving what long songs need while composing. Asks first, then restarts YuE2." },
            { term: "Engine log", body: "Live output from both engines, YuE2 lines are tagged. This is where errors explain themselves. Copy it into a bug report." },
          ]}
        />
      </GuideSection>

      <GuideSection title="AI helpers and Connections" body="Server, staff only. Who listens and who writes, plus optional outside services. Nothing here is required.">
        <P>
          <Ui>AI helpers</Ui> picks who does each job, <Ui>Connections</Ui> holds the keys, servers and local models they can use. The <Ui>Imported songs</Ui> rows pick who listens to songs you upload and who writes down their lyrics and their style
          description. <Ui>Lyric lookup</Ui> under it lets Gemini search your own SearXNG for a published lyric sheet while it
          transcribes. The <Ui>Writing helpers</Ui> rows pick who does the writing when you press <Ui>Enhance</Ui> on the Styles
          box or the sparkle button on the Lyrics box.
        </P>
        <Terms
          rows={[
            { term: "Built in composer", body: "The ACE-Step language model that already plans your songs. Runs on your GPU, takes 5 to 10 seconds, needs nothing else installed. It writes well but only loosely follows a specific request, so a punk anthem about a bicycle may come back as a punk anthem about something else." },
            { term: "Gemini", body: "Sends your prompt (and your lyrics, plus the attached song's description on a cover, for Enhance) to Google. Much better at doing exactly what you asked and at keeping every word of your style prompt. Only selectable once a key is saved under Connections." },
            { term: "OpenAI", body: "Runs the helpers with an official OpenAI key, or on your own OpenAI compatible server like LM Studio, Ollama or llama.cpp. Also transcribes uploads when you pick it under Transcription, with whisper-1 by default. Follows requests closely." },
            { term: "Score agent", body: "The model behind Revise on YuE2 songs. Any server that speaks the OpenAI API, the buttons fill in OpenAI, Gemini, OpenRouter or LM Studio. Save the address, a key if the server wants one and the model name, or load the model list. The song's score, style and lyrics plus what you asked for go to that server. Models that think before answering write much cleaner scores." },
            { term: "Local LLM", body: "Runs a language model right on your machine, nothing leaves your computer. Follows requests closely like Gemini. Pick one of the model cards and a quality, the file downloads into its own models folder next to the engine models, then loads onto your GPU the first time a helper needs it and frees its memory when a song renders or after five minutes idle. A helper refuses to run while a song is queued or rendering, so the two never share the memory." },
            { term: "Transcription providers", body: "Automatic keeps the usual behavior, Gemini with a key saved under Connections and the built in analysis without one. The built in analysis alone is rough and often wrong about the words. Whisper runs the Whisper model on your machine, or a server that speaks the OpenAI transcription API. OpenAI sends the audio to OpenAI's cloud or your own server. The heard lines are always organized into sections by the Local LLM model card. A song render waits for a running transcription to finish before it starts." },
            { term: "Gemini only", body: "Staff only. Skips the engine's own listening step, which is most of the 40 seconds an import takes, and lets Gemini write both the lyrics and the style description. Needs a Gemini key. Tempo, key and time signature stay blank on imports while it is on. It overrides the Lyrics and Style description choices." },
            { term: "Style description", body: "Who writes the Styles text for an import. The built in analysis is the engine's own listen and is often vague or plain wrong about the instruments. Gemini listens to the file and writes a proper style prompt instead, in the same shape the Enhance button produces. Also powers Redescribe in Song Details." },
            { term: "Lyric lookup", body: "Gemini searches your own SearXNG instance for a published lyric sheet, opens the pages that match the song you uploaded and checks them against the recording while it transcribes. What is actually sung always wins, so covers, live takes, edits and parodies keep their real words and a sheet only fills in words that were hard to make out. If the first search brings back the wrong song it rewrites the query and tries once more. Needs the toggle on, a Gemini key and the address of a SearXNG whose JSON output is switched on. Costs one extra Gemini call per import, and it runs on Retranscribe too." },
            { term: "Whisper", body: "Turbo is the default, a 1.6 GB download that handles singing and many languages well. Small is fine for clean recordings. The voice activity detector rides along with either download and keeps the transcription from inventing lines in instrumental parts. Or point at your own server that speaks the OpenAI transcription API, like speaches, faster-whisper-server or Groq: save the address, an optional key and the model." },
            { term: "Gemini key", body: "Paste a Google AI Studio API key and uploaded songs get their lyrics transcribed properly, credited to the artist with the real title when the song is recognised. Also powers Retranscribe in Song Details. The key stays on this computer, only the audio of the song you upload or the text you ask about is sent." },
          ]}
        />
      </GuideSection>

      <GuideSection title="Storage" body="Server, staff only. Where the bytes are.">
        <Table
          head={["Folder", "What is in it", "Clearable"]}
          rows={[
            ["Songs", "Playback MP3s and the saved engine audio that makes songs editable.", "No, use the trash"],
            ["Uploads", "Original files you added, kept until the import finishes.", "Yes"],
            ["Voices", "Saved singer references.", "No, delete voices in the Library"],
            ["WAV cache", "Decoded WAV downloads, rebuilt on demand.", "Yes"],
            ["Waveform cache", "Waveform shapes for the audio cards, rebuilt on demand.", "Yes"],
            ["Scores", "Melodies YuE2 transcribed from cover sources, one per song and Score choice, rebuilt on demand.", "Yes"],
            ["Logs", "Engine output for bug reports.", "Yes"],
            ["Temporary files", "Scratch space, safe to clear when nothing is running.", "Yes"],
            ["Models", "Downloaded sound models and composers, plus the YuE2 files in their own subfolder.", "No, delete files from the folder"],
            ["Writing helpers", "The local language model files the writing helpers load.", "No"],
            ["Whisper", "Transcription models and the voice detector.", "No"],
            ["LoRAs", "Style add-ons for the sound models.", "No, delete them in the Library LoRAs tab"],
            ["Engine", "The music engine binaries, YuE2 in its own subfolder.", "No"],
          ]}
        />
        <P>The data folder path at the top has a copy button. Everything Runo makes lives under it, so backing that folder up backs up your whole library.</P>
      </GuideSection>

      <GuideSection title="Site and sign in" body="Server, staff only.">
        <P>The site name and icon show up in browser tabs, on the sign in page and on shared song cards. The public address is used for shared links and Discord sign in. Discord sign in needs an application from the Discord developer portal: copy the redirect address shown there into its OAuth2 Redirects, then paste the client id and secret back. Link your own Discord before turning on Require sign in so you stay staff. Approve new accounts makes new people wait until staff lets them in.</P>
      </GuideSection>

      <GuideSection title="People" body="Server, staff only.">
        <P>The queue limit caps how many creates one person can have waiting, and the invite cap is the most songs a normal user can hand out per invite. Staff are never limited. The list below shows everyone with their role, people waiting to be let in come first, and a search box shows up once the list gets long.</P>
      </GuideSection>

      <GuideSection title="Setup wizard" body="The Server side of Settings has a Run setup again link under its tabs. It is the same wizard that ran on first launch.">
        <Bullets
          items={[
            <>Step one picks the hardware backend, step two the sound models, composer size and a quality for each with a total download estimate, step three downloads everything with progress, step four starts the engine.</>,
            <>Running it again is safe. Installed items are skipped, so it is the quickest way to add several models at once.</>,
            <>
              If the sidebar badge says <Ui>Setup needed</Ui>, something core is missing. The wizard tells you what.
            </>,
          ]}
        />
      </GuideSection>

      <GuideSection title="Resetting">
        <P>
          Every settings tab has a reset button at the bottom that only touches that tab. There is no global reset. Deleting the data folder under <Path parts={["Settings", "Storage"]} /> with the app closed starts completely fresh, including your library, so do not.
        </P>
      </GuideSection>
    </>
  );
}
