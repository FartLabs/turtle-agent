import type { Quad } from "@rdfjs/types";

/**
 * QuadInterceptor intercepts quads added and removed from a Store.
 * Methods can be either synchronous or asynchronous.
 */
export interface QuadInterceptor {
  addQuad: (quad: Quad) => void | Promise<void>;
  removeQuad: (quad: Quad) => void | Promise<void>;
}
