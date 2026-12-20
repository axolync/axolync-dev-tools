export interface DirectTempUse {
  file: string;
  line: number;
  text: string;
}

/** Find lines that call `tmpdir` or `mkdtemp`, in any form, or give one of them another name. */
export function findDirectTempUse(paths: string[]): DirectTempUse[];
