import { describe, expect, it, vi } from 'vitest'

vi.mock('../../views/ShareKeyView.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../views/HomeView.vue', () => ({ default: { template: '<div />' } }))

import router from '../index'

// The fragment of a share link holds the secret that decrypts the key
describe('share link redirects', () => {
  it.each([
    ['/share/tok#secret', /^\/(en|fr)\/share\/tok#secret$/],
    ['/share/tok?lang=fr#secret', /^\/fr\/share\/tok#secret$/],
    ['/en/share/tok?lang=fr#secret', /^\/fr\/share\/tok#secret$/],
  ])('keeps the fragment of %s', async (from, to) => {
    await router.push('/')
    await router.push(from)
    expect(router.currentRoute.value.fullPath).toMatch(to)
  })
})
