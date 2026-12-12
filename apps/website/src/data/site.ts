import { changelog } from './changelog'

export const SITE_NAME = 'LaQta'
export const CHROME_STORE_URL =
  'https://chromewebstore.google.com/detail/laqta-super-screenshot/boeplfdhkfhnafllhadgjinjbgleafpn'
export const REPO_URL = 'https://github.com/ahmedsabryfr/LaQta'
export const RELEASES_URL = `${REPO_URL}/releases`
/** Links to a file in the repository's default branch. */
export const repoFile = (path: string) => `${REPO_URL}/blob/HEAD/${path}`

export const latestRelease = changelog[0]!
export const VERSION = latestRelease.version

export const DEFAULT_DESCRIPTION =
  'LaQta is a free, open-source Chrome extension that has Chrome redraw the page at up to 7× resolution, so your screenshots stay sharp when someone zooms in. Nothing is uploaded.'
