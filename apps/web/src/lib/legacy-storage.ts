for (const name of ["ui", "create", "player", "share-volume"]) {
  try {
    const old = localStorage.getItem(`opensuno-${name}`);
    if (old !== null && localStorage.getItem(`runo-${name}`) === null) localStorage.setItem(`runo-${name}`, old);
    localStorage.removeItem(`opensuno-${name}`);
  } catch {
    break;
  }
}

export {};
