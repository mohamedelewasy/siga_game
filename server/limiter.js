import NodeCache from 'node-cache';

/** Counts events per id. Each id's count resets when its window ends. */
export function createLimiter({ max, windowSeconds }) {
  // Without clones, raising a count doesn't restart its window.
  const cache = new NodeCache({ stdTTL: windowSeconds, useClones: false });

  return {
    isFull: (id) => (cache.get(id)?.count ?? 0) >= max,
    add(id) {
      const entry = cache.get(id);
      if (entry) entry.count += 1;
      else cache.set(id, { count: 1 });
    },
  };
}
