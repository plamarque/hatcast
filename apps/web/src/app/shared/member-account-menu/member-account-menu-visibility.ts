import {
  isAccountPath,
  pathFromUrl,
  shouldShowMemberNav,
} from '../../layout/member-shell/member-shell-nav-visibility'

/** Mobile keeps the shared menu on the account page. Desktop uses the page action there. */
export function shouldShowAccountChrome(url: string, mobile = false): boolean {
  const path = pathFromUrl(url)
  return shouldShowMemberNav(url) && (mobile || !isAccountPath(path))
}

/** Paths that hide logout in the account menu (admin / event detail). */
export function shouldShowAccountMenuLogout(url: string): boolean {
  const path = pathFromUrl(url)

  if (/^\/saison\/[^/]+\/event\/[^/]+$/.test(path)) {
    return false
  }
  if (/^\/saison\/[^/]+\/admin\/(membres|participants)$/.test(path)) {
    return false
  }
  if (/^\/saison\/[^/]+\/event\/[^/]+\/admin\/participants$/.test(path)) {
    return false
  }
  if (/^\/troupes\/[^/]+\/admin\/membres$/.test(path)) {
    return false
  }
  if (path === '/troupe/admin/membres') {
    return false
  }

  return true
}
