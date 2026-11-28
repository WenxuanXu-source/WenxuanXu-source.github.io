export interface Collection {
  id: string;
  title: string;
}

export interface Resource {
  id: string;
  title: string;
  creator: string;
  description: string;
  collection: string;
  format: string;
  size: string;
  updated: string;
  file: string;
  source: string;
}

export const collections: Collection[] = [
  { id: 'research-workflows', title: 'Research Workflows' },
  { id: 'source-management', title: 'Source Management' },
  { id: 'reference-tools', title: 'Reference Tools' },
];

export const resources: Resource[] = [
  {
    id: 'reading-notes-template',
    title: 'Reading Notes Template',
    creator: 'Sample template',
    description: 'A structured Markdown sheet for arguments, evidence, questions, and follow-up reading.',
    collection: 'research-workflows',
    format: 'Markdown',
    size: '869 B',
    updated: '2026-11-28',
    file: '/files/reading-notes-template.md',
    source: '',
  },
  {
    id: 'bibliographic-record-template',
    title: 'Bibliographic Record Template',
    creator: 'Sample template',
    description: 'A clean CSV structure for maintaining a portable personal bibliography.',
    collection: 'research-workflows',
    format: 'CSV',
    size: '219 B',
    updated: '2026-11-28',
    file: '/files/bibliographic-record-template.csv',
    source: '',
  },
  {
    id: 'source-evaluation-checklist',
    title: 'Source Evaluation Checklist',
    creator: 'Sample template',
    description: 'A concise checklist for provenance, transmission, context, and scholarly reliability.',
    collection: 'reference-tools',
    format: 'Markdown',
    size: '1.3 KB',
    updated: '2026-11-28',
    file: '/files/source-evaluation-checklist.md',
    source: '',
  },
  {
    id: 'archive-metadata-template',
    title: 'Archive Metadata Template',
    creator: 'Sample template',
    description: 'A JSON record for describing downloadable scholarly resources consistently.',
    collection: 'reference-tools',
    format: 'JSON',
    size: '671 B',
    updated: '2026-11-28',
    file: '/files/archive-metadata-template.json',
    source: '',
  },
  {
    id: 'primary-source-log',
    title: 'Primary Source Log',
    creator: 'Sample template',
    description: 'A CSV ledger for shelfmarks, witnesses, access dates, and reproduction permissions.',
    collection: 'source-management',
    format: 'CSV',
    size: '228 B',
    updated: '2026-11-28',
    file: '/files/primary-source-log.csv',
    source: '',
  },
  {
    id: 'citation-style-quick-reference',
    title: 'Citation Style Quick Reference',
    creator: 'Sample template',
    description: 'A neutral worksheet for recording the elements required by common citation systems.',
    collection: 'source-management',
    format: 'Markdown',
    size: '1.1 KB',
    updated: '2026-11-28',
    file: '/files/citation-style-quick-reference.md',
    source: '',
  },
];

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}
