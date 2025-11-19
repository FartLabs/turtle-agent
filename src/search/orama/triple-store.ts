import { create, insert, remove, search } from "@orama/orama";

/**
 * OramaTriple is a triple in the Orama triple store.
 */
export interface OramaTriple {
  subject: string;
  predicate: string;
  object: string;
}

/**
 * OramaTripleStore is an Orama triple store for RDF triples.
 */
export type OramaTripleStore = ReturnType<typeof createOramaTripleStore>;

/**
 * createOramaTripleStore creates an Orama triple store.
 */
export function createOramaTripleStore() {
  return create({
    schema: {
      subject: "string",
      predicate: "string",
      object: "string",
    },
  });
}

/**
 * insertTriple inserts a triple into an Orama triple store.
 */
export async function insertTriple(
  orama: OramaTripleStore,
  triple: OramaTriple,
): Promise<string> {
  return await insert(orama, {
    subject: triple.subject,
    predicate: triple.predicate,
    object: triple.object,
  });
}

/**
 * removeTriple removes a triple from an Orama triple store.
 */
export async function removeTriple(
  orama: OramaTripleStore,
  triple: OramaTriple,
): Promise<string | null> {
  const foundId = await findTriple(orama, triple);
  if (!foundId) {
    return null;
  }

  await remove(orama, foundId);
  return foundId;
}

/**
 * findTriple finds a triple in an Orama triple store.
 */
export async function findTriple(
  orama: OramaTripleStore,
  triple: OramaTriple,
): Promise<string | null> {
  // Try exact search first
  const [s, p, o] = await Promise.all([
    search(orama, {
      term: triple.subject,
      properties: ["subject"],
      exact: true,
    }),
    search(orama, {
      term: triple.predicate,
      properties: ["predicate"],
      exact: true,
    }),
    search(orama, {
      term: triple.object,
      properties: ["object"],
      exact: true,
    }),
  ]);

  // Build complete sets of document IDs for each search result
  const setS = new Set<string>();
  for (const hit of s.hits) {
    setS.add(hit.id);
  }

  const setP = new Set<string>();
  for (const hit of p.hits) {
    setP.add(hit.id);
  }

  const setO = new Set<string>();
  for (const hit of o.hits) {
    setO.add(hit.id);
  }

  // If exact search found results in all three sets, find intersection
  if (setS.size > 0 && setP.size > 0 && setO.size > 0) {
    // Check each ID in the smallest set for efficiency
    const smallestSet = setS.size <= setP.size && setS.size <= setO.size
      ? setS
      : setP.size <= setO.size
      ? setP
      : setO;

    for (const id of smallestSet) {
      // Verify the ID exists in all three sets
      if (setS.has(id) && setP.has(id) && setO.has(id)) {
        return id;
      }
    }
  }

  // Fallback: if exact search didn't work (e.g., due to special characters),
  // try non-exact search and filter for exact matches
  const [sNonExact, pNonExact, oNonExact] = await Promise.all([
    search(orama, {
      term: triple.subject,
      properties: ["subject"],
      exact: false,
    }),
    search(orama, {
      term: triple.predicate,
      properties: ["predicate"],
      exact: false,
    }),
    search(orama, {
      term: triple.object,
      properties: ["object"],
      exact: false,
    }),
  ]);

  // Build sets from non-exact search results
  const setSNonExact = new Set<string>();
  for (const hit of sNonExact.hits) {
    // Filter for exact match
    if (hit.document.subject === triple.subject) {
      setSNonExact.add(hit.id);
    }
  }

  const setPNonExact = new Set<string>();
  for (const hit of pNonExact.hits) {
    // Filter for exact match
    if (hit.document.predicate === triple.predicate) {
      setPNonExact.add(hit.id);
    }
  }

  const setONonExact = new Set<string>();
  for (const hit of oNonExact.hits) {
    // Filter for exact match
    if (hit.document.object === triple.object) {
      setONonExact.add(hit.id);
    }
  }

  // Find intersection of filtered non-exact results
  if (setSNonExact.size > 0 && setPNonExact.size > 0 && setONonExact.size > 0) {
    const smallestSetNonExact = setSNonExact.size <= setPNonExact.size &&
        setSNonExact.size <= setONonExact.size
      ? setSNonExact
      : setPNonExact.size <= setONonExact.size
      ? setPNonExact
      : setONonExact;

    for (const id of smallestSetNonExact) {
      if (
        setSNonExact.has(id) && setPNonExact.has(id) && setONonExact.has(id)
      ) {
        return id;
      }
    }
  }

  return null;
}
