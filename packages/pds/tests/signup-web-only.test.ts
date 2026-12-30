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
