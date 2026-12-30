const reloadNote = "This part of Runo could not load. Runo was probably updated while this page was open, reload the page and try again";

window.addEventListener("vite:preloadError", (e) => {
  if (e.payload instanceof Error) e.payload.message = reloadNote;
});
