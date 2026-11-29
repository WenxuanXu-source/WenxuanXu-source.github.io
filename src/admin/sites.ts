export interface SiteRegistration {
  id: string;
  name: string;
  owner: string;
  repo: string;
  branch: string;
  publicUrl: string;
  kind: 'main' | 'archive';
}

export const MAIN_SITE: SiteRegistration = {
  id: 'main',
  name: 'Wenxuan Xu',
  owner: 'WenxuanXu-source',
  repo: 'WenxuanXu-source.github.io',
  branch: 'main',
  publicUrl: 'https://www.wenxuanxu.uk',
  kind: 'main',
};

export const ARCHIVE_SITE: SiteRegistration = {
  id: 'archive',
  name: 'BnKnArchive',
  owner: 'WenxuanXu-source',
  repo: 'BnKnArchive',
  branch: 'main',
  publicUrl: 'https://archive.wenxuanxu.uk',
  kind: 'archive',
};

export const SITES = [MAIN_SITE, ARCHIVE_SITE] as const;
