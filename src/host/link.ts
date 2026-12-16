/** Charts that share a cursor, by the name in their `link` prop. Plain module state: every wrapper gets it for free. */
import type { Positions } from '../core/types';

/** A place along x that another chart can look up: a day number or number, or a category's name. */
export interface Cursor {
  kind: Positions['kind'];
  at: number | string;
}

export interface Linked {
  /** Show the readout at this place, or none. */
  follow(cursor: Cursor | null): void;
  /** Show this stretch of x, or all of it. */
  reach(kind: Positions['kind'], range: [number, number] | null): void;
}

const groups = new Map<string, Set<Linked>>();

/** Returns a function that leaves the group again. */
export function join(name: string, member: Linked): () => void {
  let group = groups.get(name);
  if (!group) groups.set(name, (group = new Set()));
  group.add(member);
  return () => {
    group.delete(member);
    if (!group.size && groups.get(name) === group) groups.delete(name);
  };
}

export function stretch(name: string, from: Linked, kind: Positions['kind'], range: [number, number] | null): void {
  for (const member of groups.get(name) ?? []) if (member !== from) member.reach(kind, range);
}

export function tell(name: string, from: Linked, cursor: Cursor | null): void {
  for (const member of groups.get(name) ?? []) if (member !== from) member.follow(cursor);
}
