import { redirect } from 'next/navigation'
import DashboardCatchAll from '@/app/dashboard/[[...path]]/page'

jest.mock('next/navigation', () => ({
  redirect: jest.fn(),
}))

describe('Dashboard catch-all: search/explore queries', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('redirects /dashboard/explore with search params to /', async () => {
    await DashboardCatchAll({
      params: Promise.resolve({ path: ['explore'] }),
      searchParams: Promise.resolve({ q: 'civic tech', tab: 'trending' }),
    })
    expect(redirect).toHaveBeenCalledWith('/?q=civic+tech&tab=trending')
  })

  it('redirects /dashboard/search to / instead of the missing /search (#883)', async () => {
    await DashboardCatchAll({
      params: Promise.resolve({ path: ['search'] }),
      searchParams: Promise.resolve({ q: 'democracy' }),
    })
    expect(redirect).toHaveBeenCalledWith('/?q=democracy')
  })

  it('redirects /dashboard/search with no search to /', async () => {
    await DashboardCatchAll({ params: Promise.resolve({ path: ['search'] }) })
    expect(redirect).toHaveBeenCalledWith('/')
  })

  it('still maps other dashboard pages to their own path', async () => {
    await DashboardCatchAll({ params: Promise.resolve({ path: ['searching'] }) })
    expect(redirect).toHaveBeenCalledWith('/searching')
  })
})
