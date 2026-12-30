import { describe, expect } from 'vitest'
import { noAppViewTest } from './_fixtures.js'

const it = noAppViewTest.extend(
  'networkOptions',
  { scope: 'file' },
  { pds: { inviteRequired: false, signupWebOnly: true } },
)

describe('PDS_SIGNUP_WEB_ONLY', () => {
  it('refuses a new account through the API and names the page', async ({
    network,
  }) => {
    const agent = network.pds.getAgent()
    await expect(
      agent.api.com.atproto.server.createAccount({
        handle: 'bot.test',
        email: 'bot@example.com',
        password: 'bot-password',
      }),
    ).rejects.toThrow('/account')

    const { data } = await agent.api.com.atproto.sync.listRepos()
    expect(data.repos).toHaveLength(0)
  })

  it('keeps the registration in the browser working', async ({ network }) => {
    // The store behind the sign-up page, as in kem-key-accounts.test.ts
    const { store } = (network.pds.ctx.oauthProvider as any).accountManager
    const account = await store.createAccount({
      locale: 'de',
      handle: 'mensch.test',
      email: 'mensch@example.com',
      password: 'mensch-password',
    })
    const { data } = await network.pds
      .getAgent()
      .api.com.atproto.sync.listRepos()
    expect(data.repos.map((r) => r.did)).toEqual([account.did])
  })

  it('still requires service auth to bring an existing DID', async ({
    network,
  }) => {
    const agent = network.pds.getAgent()
    await expect(
      agent.api.com.atproto.server.createAccount({
        did: 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa',
        handle: 'umzug.test',
        email: 'umzug@example.com',
        password: 'umzug-password',
      }),
    ).rejects.toThrow('Missing auth to create account with did')
  })
})
