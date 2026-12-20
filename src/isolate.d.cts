type Hook = (callback: () => void) => unknown;

export interface RunnerHooks {
  beforeEach: Hook;
  afterEach: Hook;
  /** The hook for the end of a test file. With it, folders made outside any test are deleted there. */
  afterAll?: Hook;
}

export interface IsolationOptions {
  /** Fill the new folder, and return more variables to set for the test. */
  prepare?: (folder: string) => Record<string, string | undefined> | void;
  /** The start of each folder's name. Defaults to the name in the nearest package.json. */
  label?: string;
}

/** Give every test its own empty folder, named by AXOLYNC_TEST_OUTPUT_DIR, through a runner's hooks. */
export function isolateEachTest(hooks: RunnerHooks, options?: IsolationOptions): void;

/** Fail unless the running test has a folder of its own. */
export function assertIsolated(): void;
