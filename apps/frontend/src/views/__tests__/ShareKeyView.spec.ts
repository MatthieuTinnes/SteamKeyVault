import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import axios from 'axios'
import { i18n } from '@/i18n'
import { encryptValue, shareSecretToHash } from '@/utils/crypto'
import ShareKeyView from '../ShareKeyView.vue'

vi.mock('axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('@/api/apiHelper', () => ({
  API_BASE_URL: 'http://test/api',
  TURNSTILE_SITE_KEY: 'site-key',
  getAxiosConfig: () => ({}),
  ensureCSRFToken: vi.fn(),
}))
vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: vi.fn() }) }))

const secret = new Uint8Array(32).fill(7)

async function mountView(hash: string, info: Record<string, unknown> = {}) {
  vi.mocked(axios.get).mockResolvedValue({
    data: {
      token: 'tok', game_name: 'Portal', donor_username: 'donor', expires_at: '2030-01-01T00:00:00Z',
      revealed: false, expired: false, used: false, encrypted: true, ...info,
    },
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:locale/share/:token', component: ShareKeyView }],
  })
  await router.push(`/en/share/tok${hash}`)
  const wrapper = mount(ShareKeyView, {
    attachTo: document.body,
    global: {
      plugins: [router, i18n],
      stubs: {
        Textarea: true,
        Button: {
          props: ['label', 'disabled'],
          template: '<button :disabled="disabled">{{ label }}</button>',
        },
      },
    },
  })
  await flushPromises()
  const revealButton = wrapper.findAll('button').find((b) => b.text() === 'Reveal key')!
  return { wrapper, revealButton }
}

describe('ShareKeyView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    document.body.innerHTML = ''
    // The captcha is solved as soon as it is rendered
    window.turnstile = {
      render: (_, options) => {
        options.callback('cf_token')
        return 'widget'
      },
      reset: vi.fn(),
    }
  })

  it('decrypts the key with the secret of the link', async () => {
    const { wrapper, revealButton } = await mountView(shareSecretToHash(secret))
    vi.mocked(axios.post).mockResolvedValue({ data: { key: await encryptValue('AAAAA-BBBBB', secret) } })

    await revealButton.trigger('click')
    await vi.waitFor(() => expect(wrapper.find('.key-value').text()).toBe('AAAAA-BBBBB'))
  })

  it.each(['', shareSecretToHash(secret).slice(0, -5)])('does not consume the link when its secret is "%s"', async (hash) => {
    const { wrapper, revealButton } = await mountView(hash)

    expect(wrapper.text()).toContain('This link is incomplete')
    expect(revealButton.attributes('disabled')).toBeDefined()
    await revealButton.trigger('click')
    expect(axios.post).not.toHaveBeenCalled()
  })

  it('still reveals the links created before shared keys were encrypted', async () => {
    const { wrapper, revealButton } = await mountView('', { encrypted: false })
    vi.mocked(axios.post).mockResolvedValue({ data: { key: 'AAAAA-BBBBB' } })

    await revealButton.trigger('click')
    await vi.waitFor(() => expect(wrapper.find('.key-value').text()).toBe('AAAAA-BBBBB'))
  })

  it('explains that the key cannot be decrypted with a wrong secret', async () => {
    const { wrapper, revealButton } = await mountView(shareSecretToHash(new Uint8Array(32)))
    vi.mocked(axios.post).mockResolvedValue({ data: { key: await encryptValue('AAAAA-BBBBB', secret) } })

    await revealButton.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('could not be decrypted'))
    expect(wrapper.find('.key-value').exists()).toBe(false)
  })
})
