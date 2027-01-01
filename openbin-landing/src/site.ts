// Every outbound URL the landing uses more than once. The static site has no
// runtime config, so these are the hosted product's addresses.
export const links = {
  app: 'https://app.openbin.ai',
  docs: 'https://app.openbin.ai/docs',
  community: 'https://app.openbin.ai/community',
  blog: 'https://app.openbin.ai/blog',
  blogNew: 'https://app.openbin.ai/blog/new',
  openapk: 'https://openapk.ai',
  github: 'https://github.com/openbin-ai/platform',
  binnyRepo: 'https://github.com/openbin-ai/binny',
  pluginDocs: 'https://github.com/openbin-ai/binny/blob/main/docs/PLUGINS.md',
  discord: 'https://discord.gg/qTu9NFFnjs',
  securityPolicy: 'https://github.com/openbin-ai/platform/blob/master/SECURITY.md',
  contributing: 'https://github.com/openbin-ai/platform/blob/master/CONTRIBUTING.md',
  license: 'https://github.com/openbin-ai/platform/blob/master/LICENSE',
  email: 'husam@openbin.ai',
}

export const API_BASE: string = import.meta.env.VITE_API_BASE ?? 'https://api.openapk.ai'
