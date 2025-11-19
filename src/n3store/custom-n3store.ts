import { Store } from "n3";
import type { DatasetCore, Quad, Term } from "@rdfjs/types";
import type { QuadInterceptor } from "src/n3store/interceptors/interceptor.ts";

export class CustomN3Store extends Store {
  private interceptorQueue: Promise<void> = Promise.resolve();

  public constructor(private interceptors: QuadInterceptor[] = []) {
    super();
  }

  // Ensure size property is accessible
  public get size(): number {
    return super.size;
  }

  public addInterceptor(interceptor: QuadInterceptor): void {
    this.interceptors.push(interceptor);
  }

  public removeInterceptor(interceptor: QuadInterceptor): void {
    const index = this.interceptors.indexOf(interceptor);
    if (index > -1) {
      this.interceptors.splice(index, 1);
    }
  }

  /**
   * Notify interceptors synchronously. Executes sync interceptors immediately
   * and returns async interceptors to be queued.
   */
  private notifyInterceptorsSync(
    method: "addQuad" | "removeQuad",
    quad: Quad,
  ): Promise<void> | null {
    const asyncPromises: Promise<void>[] = [];

    for (let index = 0; index < this.interceptors.length; index++) {
      const interceptor = this.interceptors[index];
      try {
        const result = interceptor[method](quad);
        // If the interceptor method returns a Promise, collect it for async handling
        if (result instanceof Promise) {
          asyncPromises.push(
            (result as Promise<void>).catch((error) => {
              console.error(
                `Error in interceptor ${index} during ${method}:`,
                error,
                "Quad:",
                quad,
              );
              // Continue with other interceptors even if one fails...
            }),
          );
        }
        // Synchronous interceptors (returning void) are executed immediately above
      } catch (error) {
        console.error(
          `Error in interceptor ${index} during ${method}:`,
          error,
          "Quad:",
          quad,
        );
        // Continue with other interceptors even if one fails...
      }
    }

    // Return a promise that awaits all async operations, or null if none
    if (asyncPromises.length > 0) {
      return Promise.all(asyncPromises).then(() => {});
    }
    return null;
  }

  public addQuad(...args: Parameters<Store["addQuad"]>): boolean {
    const result = super.addQuad(...args);
    if (result) {
      // args[0] is the Quad parameter from the N3 Store addQuad method.
      const quad = args[0] as Quad;
      // Call all interceptors (sync execute immediately, async are queued)
      const asyncPromise = this.notifyInterceptorsSync("addQuad", quad);
      if (asyncPromise) {
        // Queue async interceptor operations sequentially to avoid Orama concurrency issues
        // We can't await because addQuad must be synchronous, but we queue operations
        this.interceptorQueue = this.interceptorQueue.then(() => asyncPromise)
          .catch((_error) => {
            // Errors are already logged in notifyInterceptorsSync
          });
      }
    }

    return result;
  }

  public removeQuad(
    ...args: Parameters<Store["removeQuad"]>
  ): boolean {
    const result = super.removeQuad(...args);
    if (result) {
      // args[0] is the Quad parameter from the N3 Store removeQuad method.
      const quad = args[0] as Quad;
      // Call all interceptors (sync execute immediately, async are queued)
      const asyncPromise = this.notifyInterceptorsSync("removeQuad", quad);
      if (asyncPromise) {
        // Queue async interceptor operations sequentially to avoid Orama concurrency issues
        // We can't await because removeQuad must be synchronous, but we queue operations
        this.interceptorQueue = this.interceptorQueue.then(() => asyncPromise)
          .catch((_error) => {
            // Errors are already logged in notifyInterceptorsSync
          });
      }
    }

    return result;
  }

  // DatasetCore interface methods for SPARQL compatibility
  public add(quad: Quad): this {
    this.addQuad(quad);
    return this;
  }

  public delete(quad: Quad): this {
    this.removeQuad(quad);
    return this;
  }

  public has(quad: Quad): boolean {
    return super.has(quad);
  }

  public match(
    subject?: Term | null,
    predicate?: Term | null,
    object?: Term | null,
    graph?: Term | null,
  ): DatasetCore<Quad, Quad> {
    // Create a new dataset with the matching quads
    const dataset = new Store();
    for (const quad of super.match(subject, predicate, object, graph)) {
      dataset.add(quad);
    }

    return dataset;
  }

  public [Symbol.iterator](): IterableIterator<Quad> {
    return super[Symbol.iterator]();
  }
}
