// Remembers a name typed into the box until its wrap is on screen, then tells the server once.
// Opening a shared link leaves no such note, so it is not counted.
const KEY = "typed-name";

/** Storage and beacons can be switched off in a browser. The visitor must never notice. */
function quietly(run: () => void) {
  try {
    run();
  } catch {}
}

export const rememberTyped = (login: string) => quietly(() => sessionStorage.setItem(KEY, login.toLowerCase()));

export const reportTyped = (login: string) =>
  quietly(() => {
    if (sessionStorage.getItem(KEY) !== login.toLowerCase()) return;
    sessionStorage.removeItem(KEY);
    navigator.sendBeacon("/api/lookups", JSON.stringify({ login }));
  });
