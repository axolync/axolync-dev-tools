export interface TempDirOptions {
  /** The start of the folder's name. Defaults to the name in the nearest package.json, and to `temp` during a test. */
  label?: string;
  /** Make the folder in this place instead of the operating system's temp folder. */
  within?: string;
}

/**
 * Make a new, empty folder and return its path.
 *
 * During a test it goes inside that test's own folder and disappears with it. Anywhere else, or
 * with `within`, it is deleted when the test file or the process ends.
 */
export function makeTempDir(options?: TempDirOptions): string;

/** Pass a new folder to `work`, and delete it when `work` is done, also when it fails. */
export function withTempDir<Result>(work: (folder: string) => Result, options?: TempDirOptions): Result;
