/** Writing `.env.example` from a schema, and telling when one is out of date. */
import type { EnvVariable } from './describe.js';

const TITLES: Partial<Record<EnvVariable['group'], string>> = {
  server: 'Server only',
  client: 'Sent to the browser',
  shared: 'Server and browser',
};

/** A value as an env file holds it: quoted only when it has to be. */
function quoted(value: string): string {
  return /^$|^[\w./:@%+,?&=~-]+$/.test(value) ? value : JSON.stringify(value);
}

function entry(variable: EnvVariable): string {
  const notes = [
    variable.expects,
    variable.required ? 'required' : variable.default === undefined ? 'optional' : 'has a default',
    variable.secret && 'secret',
  ].filter(Boolean);
  const lines = [...(variable.description?.split('\n') ?? []), notes.join(', ')];
  // Commented out: leaving it alone keeps the default.
  const assignment = `${variable.required ? '' : '# '}${variable.name}=${quoted(variable.default ?? '')}`;
  return [...lines.map((line) => `# ${line}`), assignment].join('\n');
}

/** The text of a `.env.example` for these variables. */
export function formatExample(variables: readonly EnvVariable[]): string {
  const blocks: string[] = [];
  let group: string | undefined;
  for (const variable of variables) {
    const title = TITLES[variable.group];
    if (title && variable.group !== group) blocks.push(`# --- ${title} ---`);
    group = variable.group;
    blocks.push(entry(variable));
  }
  return `${blocks.join('\n\n')}\n`;
}

/** The names an example file mentions, commented out or not. */
export function exampleNames(text: string): string[] {
  return [...text.matchAll(/^[ \t]*(?:#[ \t]*)?(?:export[ \t]+)?([A-Za-z_][\w.-]*)=/gm)].map(
    (match) => match[1],
  );
}
