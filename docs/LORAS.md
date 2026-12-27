# LoRAs

A LoRA is a small add-on trained on top of a model that pulls its songs toward what it learned, like a genre or a sound. Runo works with LoRAs for the ACE-Step sound models and for the ACE Music Flash composer.

- [Get a LoRA](#get-a-lora)
- [Use one on a song](#use-one-on-a-song)
- [The LoRA Lab](#the-lora-lab)
- [Merge LoRAs](#merge-loras)

## Get a LoRA

<p align="center"><img src="images/lora-recommended.webp" width="900" alt="The Recommended tab of the LoRA Lab with a LoRA for the Flash composer"></p>

The easiest way is the **Recommended** tab, in the LoRA Lab or in the LoRAs tab of the Library. It is a hand picked list of LoRAs from HuggingFace, split into **2B models**, **XL models** and **Flash**, with a download button on each. Some LoRAs need a trigger word in the style, and Runo adds it for you.

For anything else, press **Add LoRA**:

<p align="center"><img src="images/lora-add.webp" width="560" alt="The Add a LoRA dialog with a drop zone, a HuggingFace box and the adapters folder"></p>

- Drop a `.safetensors` file, or a zip of a folder with `adapter_model.safetensors` inside.
- Or paste a HuggingFace repo name or a link to the file and press **Download**.
- Or copy files into the adapters folder shown at the bottom yourself and press the rescan button.

Every LoRA card shows which models it fits (**2B**, **XL** or **FLASH**), its rank and its size.

## Use one on a song

<p align="center"><img src="images/lora-picker.webp" width="560" alt="The Pick a LoRA dialog showing LoRAs made for Flash"></p>

1. On the Create page, open **More Options** and find the **LoRA** row.
2. Press it and pick a LoRA. The picker only shows LoRAs that fit the model picked in the top right of the form. The ones made for other models are tucked under a link at the bottom.
3. Set **LoRA Strength**. 100% is how the LoRA was trained, lower blends it in gently, and above 100 pushes harder but can add artifacts.
4. Press **Create**.

The x on the LoRA row removes it. **Reuse Prompt** on a song brings back the LoRA it was made with.

Flash covers can also add the **Reference Flash** LoRA by themselves, see [Covers](COVERS.md).

## The LoRA Lab

The **LoRA Lab** in the sidebar is for staff. The **Manage** tab lists every LoRA with **All LoRAs**, **Favorites** and **Recommended** tabs and a search box. Use the star on a card to pin the ones you use most, and right click a card for its options, like notes and deleting its files.

## Merge LoRAs

<p align="center"><img src="images/lora-merge.webp" width="900" alt="The Merge tab of the LoRA Lab"></p>

Runo runs one LoRA at a time, so to combine two styles you merge them into a new file.

1. Open the **Merge** tab and press **Pick the first LoRA**, then **Add another**.
2. Set how hard each one pushes.
3. Name the result and pick **How to combine them**:
   - **Stack (exact)** keeps everything each LoRA learned, and the ranks add up, so the file gets bigger.
   - **Compress (SVD)** squeezes it back down to one rank and loses some detail.
4. Press **Merge**. The new LoRA lands in your adapters folder, ready to pick on Create.

Merging uses the small Python environment setup makes, so it needs setup to have finished.
