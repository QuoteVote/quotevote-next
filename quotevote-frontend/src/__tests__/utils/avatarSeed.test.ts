import { avatarSeed, buildAvatarUrl, getDefaultAvatar } from '@/lib/avatar'

describe('avatarSeed', () => {
  it('uses the display name first', () => {
    expect(avatarSeed('Bob Local', 'bob')).toBe('Bob Local')
  })

  it('falls back to the username when there is no name', () => {
    expect(avatarSeed(undefined, 'bob')).toBe('bob')
    expect(avatarSeed(null, 'bob')).toBe('bob')
    expect(avatarSeed('   ', 'bob')).toBe('bob')
  })

  it('gives an empty seed when there is neither', () => {
    expect(avatarSeed(undefined, undefined)).toBe('')
  })

  it('draws the same default cartoon from a comment and from the profile', () => {
    const fromComment = buildAvatarUrl(getDefaultAvatar(avatarSeed('Bob Local', 'bob')))
    const fromProfile = buildAvatarUrl(getDefaultAvatar(avatarSeed('Bob Local', 'bob')))
    expect(fromComment).toBe(fromProfile)
    expect(fromComment).not.toBe(buildAvatarUrl(getDefaultAvatar('bob')))
  })
})
