import { screen, waitFor } from '@testing-library/react'
import { describe,expect,it,vi } from 'vitest'
import { renderRoute } from '../support/render-with-providers'
vi.mock('@/lib/taxonomy/public',async importOriginal=>{
 const actual=await importOriginal<typeof import('@/lib/taxonomy/public')>()
 return {...actual,listCategories:vi.fn().mockResolvedValue([]),listLocations:vi.fn().mockResolvedValue([]),listEventTypes:vi.fn().mockResolvedValue([])}
})
vi.mock('@/lib/public/discovery',async importOriginal=>{
 const actual=await importOriginal<typeof import('@/lib/public/discovery')>()
 return {...actual,listSuppliers:vi.fn().mockResolvedValue({
  data:[{slug:'sample-photo-studio',name:'Sample Photo Studio',tagline:'Wedding and event photography',verification_status:'verified',public_portfolio_count:0,categories:[{slug:'photography',name:'Photography'}],base_location:{slug:'kabankalan-city',name:'Kabankalan City'},service_areas:[],event_types:[],services:[],packages:[],portfolio:[],appreciations:0,saves:0,views:0,preview_photos:[],contact:{}} ],
  meta:{current_page:1,last_page:1,per_page:12,total:1},
 })}
})
describe('/explore (retired in WP-2.2b)',()=>{
 it('/explore redirects to the Suppliers tab and keeps its filters',async()=>{
  const {router}=renderRoute('/explore?q=bloom')
  await waitFor(()=>expect(router.state.location.pathname+router.state.location.search).toBe('/?view=suppliers&q=bloom'))
  expect(await screen.findByRole('link',{name:'Sample Photo Studio'})).toHaveAttribute('href','/suppliers/sample-photo-studio')
 })
 it('/explore with no query redirects cleanly',async()=>{
  const {router}=renderRoute('/explore')
  await waitFor(()=>expect(router.state.location.pathname+router.state.location.search).toBe('/?view=suppliers'))
 })
})
