// Where the climb goes: how the stops are spaced, and what the land must make room for.
import type { Route } from "@/lib/terrain";
import type { SceneId } from "@/lib/types";

export type Values = Record<string, string | number>;
/** `values` are the numbers and names of the card. Without them the stop has no set of its own. */
export type Stop = { id: SceneId; week: number; values?: Values };

/** Weeks of trail a stop needs in front of it. The zip line and the bridge need a real gap. */
const ROOM: Partial<Record<SceneId, number>> = { merge: 5.4, lines: 5.4 };
const LEAST = 2.8;

/** Same order, same ends, but never two stops on top of each other. */
export function spaceStops(stops: Stop[], weeks: number): Stop[] {
  const last = weeks - 1;
  const room = stops.map((stop, i) => (i ? (stop.values && ROOM[stop.id]) || LEAST : 0));
  const squeeze = Math.min(1, last / Math.max(1, room.reduce((a, b) => a + b, 0)));
  const at = stops.map((stop) => stop.week);
  for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + room[i] * squeeze);
  if (at.length > 1) at[at.length - 1] = Math.min(last, at[at.length - 1]);
  for (let i = at.length - 2; i > 0; i--) at[i] = Math.min(at[i], at[i + 1] - room[i + 1] * squeeze);
  return stops.map((stop, i) => ({ ...stop, week: at[i] }));
}

/** Expects stops that are already spaced. */
export function routeOf(stops: Stop[]): Route {
  const gaps: Route["gaps"] = [];
  const cliffs: number[] = [];
  stops.forEach(({ id, week, values }, i) => {
    if (!i || !values) return;
    const before = stops[i - 1].week;
    if ((id === "merge" || id === "lines") && week - before > 3.6) gaps.push({ id, from: before + 1.6, to: week - 1.3 });
    if (id === "bestie") cliffs.push(week - 1.25);
  });
  return { ledges: stops.map((stop) => stop.week), gaps, cliffs };
}
