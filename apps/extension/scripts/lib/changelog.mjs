// Renders the root CHANGELOG.md (Keep a Changelog format) from src/data/changelog.json.

const SECTION_ORDER = [
  ['added', 'Added'],
  ['changed', 'Changed'],
  ['fixed', 'Fixed'],
  ['removed', 'Removed'],
];

export const renderChangelog = (entries) => {
  const lines = [
    '# Changelog',
    '',
    'All notable changes to LaQta are documented in this file.',
    '',
    'This file is generated from `apps/extension/src/data/changelog.json` by `pnpm changelog`. Do not edit it by hand.',
    '',
    'The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).',
  ];

  for (const entry of entries) {
    const unknown = entry.fullNotes.filter(
      (note) => !SECTION_ORDER.some(([tag]) => tag === note.tag)
    );
    if (unknown.length > 0) {
      throw new Error(
        `Unknown change tag(s) in ${entry.version}: ${unknown.map((note) => note.tag).join(', ')}`
      );
    }

    lines.push('', `## [${entry.version}] - ${entry.date}`, '', entry.headline);
    for (const [tag, heading] of SECTION_ORDER) {
      const notes = entry.fullNotes.filter((note) => note.tag === tag);
      if (notes.length === 0) continue;
      lines.push('', `### ${heading}`, '');
      for (const note of notes) lines.push(`- ${note.text}`);
    }
  }

  return `${lines.join('\n')}\n`;
};
