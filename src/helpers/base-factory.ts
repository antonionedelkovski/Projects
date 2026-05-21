/**
 * Shared base class for per-test data factories.
 *
 * Every factory (DocumentFactory, PeopleFactory, SSFactory, …) accumulates
 * created entities into an internal list and exposes the same three lifecycle
 * methods: register / list / cleanup. Subclasses add their own typed creator
 * methods (`draft()` for DQ, `department()` / `profile()` / `process()` for
 * SS, `job()` / `course()` / `person()` for PQ) that push into the shared
 * `created` array and rely on the base for tracking + teardown.
 *
 * Why no shared `create()`: each module's entities have different option
 * shapes and creation flows. Forcing a single `create<T>(...)` either loses
 * type safety or forces callers to pass an entity-type discriminator. Keep
 * the creator methods entity-specific — the SHAPE that benefits from
 * unification is the cleanup lifecycle, not the create call site.
 *
 * Subclasses must override `deleteEntity(entity)` with the module-specific
 * delete logic (API call for DQ, UI walk for PQ/SS). The base `cleanup()`
 * iterates `created` in reverse insertion order (most-recently-created
 * deleted first — mirrors the LIFO contract the lifecycle specs rely on
 * for SS process → profile → department teardown).
 */
export abstract class BaseFactory<T> {
  protected readonly created: T[] = [];

  /** Track an entity created outside this factory so cleanup also handles it. */
  register(entity: T): void {
    this.created.push(entity);
  }

  /** Snapshot of every entity created or registered so far. */
  list(): readonly T[] {
    return this.created;
  }

  /**
   * Delete every tracked entity. Called automatically by the fixture
   * teardown — tests should not invoke this directly.
   *
   * Walks `created` in reverse so dependent entities are removed before
   * their references. Per-entity failures are swallowed so one bad delete
   * doesn't mask the test result; subclasses should log explicitly when
   * they choose to swallow.
   */
  async cleanup(): Promise<void> {
    for (let i = this.created.length - 1; i >= 0; i--) {
      await this.deleteEntity(this.created[i]).catch(() => { /* logged in subclass */ });
    }
  }

  /** Module-specific delete logic. Implemented by each subclass. */
  protected abstract deleteEntity(entity: T): Promise<void>;
}
