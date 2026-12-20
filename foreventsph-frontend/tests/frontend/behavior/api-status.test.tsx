import { waitFor, screen } from '@testing-library/react'
import { beforeEach,describe,expect,it,vi } from 'vitest'
import { renderRoute } from '../support/render-with-providers'
import { listCategories,listLocations } from '@/lib/taxonomy/public'
import { listSuppliers } from '@/lib/public/discovery'
import { getFeed } from '@/lib/public/feed'
import userEvent from '@testing-library/user-event'
vi.mock('@/lib/taxonomy/public',async importOriginal=>{
 const actual=await importOriginal<typeof import('@/lib/taxonomy/public')>()
 return {...actual,listCategories:vi.fn(),listLocations:vi.fn()}
})
vi.mock('@/lib/public/discovery',async importOriginal=>{
 const actual=await importOriginal<typeof import('@/lib/public/discovery')>()
 return {...actual,listSuppliers:vi.fn()}
})
const categoryMock=vi.mocked(listCategories)
const locationMock=vi.mocked(listLocations)
vi.mock('@/lib/public/feed',async importOriginal=>{
 const actual=await importOriginal<typeof import('@/lib/public/feed')>()
 return {...actual,getFeed:vi.fn()}
})
const suppliersMock=vi.mocked(listSuppliers)
const feedMock=vi.mocked(getFeed)
const photo=(id:string,name:string)=>({id,caption:'Garden wedding',alt_text:'Couple under trees',image:{url:`https://cdn.example.test/${id}.webp`,width:800,height:600,large_url:`https://cdn.example.test/${id}-l.webp`},supplier:{slug:'lens-studio',name,category:{slug:'photography',name:'Photography'}}})
describe('public homepage',()=>{
 beforeEach(()=>{
  categoryMock.mockReset().mockResolvedValue([{slug:'photography',name:'Photography',description:null,icon_key:null,published_supplier_count:3}])
  locationMock.mockReset().mockResolvedValue([])
  suppliersMock.mockReset().mockResolvedValue({data:[],meta:{current_page:1,last_page:1,per_page:12,total:0}})
  feedMock.mockReset().mockResolvedValue({data:[],meta:{next_cursor:null,per_page:24}})
 })
 it('shows the public discovery hero and supplier onboarding path',()=>{
  renderRoute('/')
  expect(screen.getByRole('heading',{level:1,name:'Find the people behind your best celebrations.'})).toBeInTheDocument()
  expect(screen.getAllByRole('link',{name:'Explore suppliers'})[0]).toHaveAttribute('href','/explore')
  expect(screen.getByRole('link',{name:'List your business'})).toHaveAttribute('href','/supplier/register')
 })
 it('sends the What + Where search to the directory with URL filters',async()=>{
  const user=userEvent.setup()
  locationMock.mockResolvedValue([{slug:'kabankalan-city',name:'City of Kabankalan',type:'city',psgc_code:null,parent:null}])
  const {router}=renderRoute('/')
  await user.type(screen.getByLabelText('What do you need?'),'photographer')
  await user.selectOptions(await screen.findByLabelText('Where is your event?'),await screen.findByRole('option',{name:'City of Kabankalan'}))
  await user.click(screen.getByRole('button',{name:'Search'}))
  await waitFor(()=>expect(router.state.location.search).toBe('?q=photographer&location=kabankalan-city'))
 })
 it('shows categories only when they have published suppliers',async()=>{
  renderRoute('/')
  expect(await screen.findByRole('link',{name:'Photography'})).toHaveAttribute('href','/?category=photography')
 })
 it('does not invent supplier content when the directory is empty',async()=>{
  renderRoute('/')
  expect(await screen.findByRole('heading',{name:'Find the people behind your best celebrations.'})).toBeInTheDocument()
  expect(await screen.findByText('No published work here yet.')).toBeInTheDocument()
  expect(screen.queryByRole('article')).not.toBeInTheDocument()
 })
 it('shows the masonry feed of real work and loads more with the cursor',async()=>{
  const user=userEvent.setup()
  feedMock.mockResolvedValueOnce({data:[photo('01jfeed000000000000000001','Lens Studio')],meta:{next_cursor:'abc',per_page:24}})
   .mockResolvedValueOnce({data:[photo('01jfeed000000000000000002','Second Studio')],meta:{next_cursor:null,per_page:24}})
  renderRoute('/')
  expect(await screen.findByRole('link',{name:'Lens Studio'})).toHaveAttribute('href','/suppliers/lens-studio')
  expect(screen.getByRole('img',{name:'Couple under trees'})).toHaveAttribute('width','800')
  // The photo opens the supplier profile at that photo (UI_UX_GUIDELINES §9).
  expect(screen.getByRole('img',{name:'Couple under trees'}).closest('a')).toHaveAttribute('href','/suppliers/lens-studio#photo-01jfeed000000000000000001')
  await user.click(screen.getByRole('button',{name:'Load more'}))
  expect(await screen.findByRole('link',{name:'Second Studio'})).toBeInTheDocument()
  expect(feedMock).toHaveBeenLastCalledWith('','abc',{followed:[]})
  expect(screen.queryByRole('button',{name:'Load more'})).not.toBeInTheDocument()
 })
})
