import { fireEvent, waitFor, screen, within } from '@testing-library/react'
import { beforeEach,describe,expect,it,vi } from 'vitest'
import { renderRoute } from '../support/render-with-providers'
import { listCategories,listLocations } from '@/lib/taxonomy/public'
import { listSuppliers } from '@/lib/public/discovery'
import { getBestOf } from '@/lib/public/best-of'
import { getFeed } from '@/lib/public/feed'
import userEvent from '@testing-library/user-event'
vi.mock('@/lib/auth/api',async importOriginal=>({...await importOriginal<typeof import('@/lib/auth/api')>(),fetchMe:vi.fn(async()=>null)}))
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
const photo=(id:string,name:string)=>({id,caption:'Garden wedding',alt_text:'Couple under trees',image:{url:`https://cdn.example.test/${id}.webp`,width:800,height:600,large_url:`https://cdn.example.test/${id}-l.webp`},appreciations:0,views:0,appreciated:false,supplier:{slug:'lens-studio',name,logo_url:null,category:{slug:'photography',name:'Photography'}}})
const slide=(key:string,title:string,accent:string)=>({key,enabled:true,title,accent,text:'Suppliers around {place}.'})
const heroSlides=[slide('welcome','Find the people behind','your best celebrations.'),slide('suppliers','See who makes','the day happen.'),slide('planner','Plan it all','in one place.')]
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
  // Home's footer is a slim bar fixed at the bottom (WP-2.2c); the supplier band is gone.
  const footer=screen.getByRole('contentinfo')
  expect(footer).toHaveClass('fixed')
  expect(within(footer).getByRole('link',{name:'List your business'})).toHaveAttribute('href','/supplier/register')
  expect(within(footer).getByRole('link',{name:'Privacy'})).toHaveAttribute('href','/privacy')
  expect(screen.queryByRole('heading',{name:'Do you run an event business in Kabankalan City?'})).toBeNull()
 })
 it('opens for guests with the owner\'s photos, never a supplier\'s (WP-9.38)',async()=>{
  feedMock.mockResolvedValue({data:[photo('01jfeed000000000000000001','Lens Studio')],meta:{next_cursor:null,per_page:24}})
  renderRoute('/',{heroSlides,heroPhotos:['/storage/hero/1.jpg','/storage/hero/2.jpg']})
  const hero=screen.getByRole('region',{name:'Find the people behind your best celebrations.'})
  expect(within(hero).getByRole('link',{name:'Explore work'})).toHaveAttribute('href','#feed-heading')
  expect(within(hero).getByRole('link',{name:'List your business'})).toHaveAttribute('href','/supplier/register')
  await screen.findByRole('link',{name:'Lens Studio'})
  expect([...within(hero).getByRole('group',{name:'Welcome, 1 of 3'}).querySelectorAll('img')].map(img=>img.getAttribute('src'))).toEqual(['/storage/hero/1.jpg','/storage/hero/2.jpg'])
 })
 it('has the work of suppliers on the second slide of the hero (WP-9.38)',async()=>{
  const user=userEvent.setup()
  feedMock.mockResolvedValue({data:[photo('01jfeed000000000000000001','Lens Studio')],meta:{next_cursor:null,per_page:24}})
  renderRoute('/',{heroSlides})
  const work=await screen.findByRole('link',{name:'Lens Studio, open profile'})
  expect(work).toHaveAttribute('href','/suppliers/lens-studio')
  const [first,second]=[screen.getByRole('group',{name:'Welcome, 1 of 3'}),screen.getByRole('group',{name:'Suppliers, 2 of 3'})]
  expect(second).toHaveAttribute('inert')
  const track=second.parentElement!
  Object.defineProperty(track,'clientWidth',{value:1000})
  track.scrollTo=((to:ScrollToOptions)=>{track.scrollLeft=to.left!;fireEvent.scroll(track)}) as typeof track.scrollTo
  await user.click(screen.getByRole('button',{name:'Next slide'}))
  expect(second).not.toHaveAttribute('inert')
  expect(first).toHaveAttribute('inert')
  await user.click(screen.getByRole('button',{name:'Next slide'}))
  expect(screen.getByRole('group',{name:'Event planner, 3 of 3'})).not.toHaveAttribute('inert')
  expect(within(screen.getByRole('group',{name:'Event planner, 3 of 3'})).getByText('Suppliers around Negros.')).toBeInTheDocument()
  await user.click(screen.getByRole('button',{name:'Next slide'}))
  expect(first).not.toHaveAttribute('inert')
  await user.click(screen.getByRole('button',{name:'Show slide 2: Suppliers'}))
  expect(within(second).getByRole('link',{name:'See all suppliers'})).toHaveAttribute('href','/?view=suppliers')
 })
 it('puts admin picks first on the supplier slide, then the feed without repeats (WP-9.40)',async()=>{
  const album={id:'01jalbum00000000000000001',title:'Debut'}
  const meta={next_cursor:null,per_page:24}
  vi.mocked(getBestOf).mockResolvedValueOnce({data:[photo('01jfeed000000000000000003','Pick Studio'),{...photo('01jfeed000000000000000004','Album Studio'),album}],meta})
  feedMock.mockResolvedValue({data:[photo('01jfeed000000000000000001','New Studio'),photo('01jfeed000000000000000003','Pick Studio'),{...photo('01jfeed000000000000000005','Album Studio'),album}],meta})
  renderRoute('/',{heroSlides})
  await screen.findByRole('link',{name:'Pick Studio, open profile'})
  expect(screen.getAllByRole('link',{name:/, open profile$/}).map(link=>link.getAttribute('aria-label'))).toEqual(['Pick Studio, open profile','Album Studio, open profile','New Studio, open profile'])
 })
 it('gives the first slide that is on the page heading (WP-9.39)',()=>{
  renderRoute('/',{heroSlides:heroSlides.slice(2)})
  expect(screen.getAllByRole('heading',{level:1})).toHaveLength(1)
  expect(screen.getByRole('heading',{level:1,name:'Plan it all in one place.'})).toBeInTheDocument()
  expect(screen.queryByRole('button',{name:'Next slide'})).toBeNull()
 })
 it('leaves out the suppliers slide while nobody has published work (WP-9.38)',async()=>{
  renderRoute('/',{heroSlides})
  await screen.findByText('No published work here yet.')
  expect(screen.getByRole('group',{name:'Event planner, 2 of 2'})).toBeInTheDocument()
  expect(screen.queryByRole('link',{name:'See all suppliers'})).toBeNull()
 })
 it('has a hero without pictures while the owner has added none (WP-9.38)',()=>{
  renderRoute('/',{heroSlides})
  const hero=screen.getByRole('region',{name:'Find the people behind your best celebrations.'})
  expect(hero.querySelector('img')).toBeNull()
 })
 it.each([['a signed-in visitor','/',{heroSlides,signedIn:true}],['a search','/?q=garden',{heroSlides}],['a category','/?category=photography',{heroSlides}],['a Home whose slides are all off','/',{}]])('keeps the slim heading for %s (WP-9.38)',async(_who,path,props)=>{
  renderRoute(path,props)
  expect(await screen.findByRole('heading',{level:1,name:'Find the people behind your best celebrations.'})).toBeInTheDocument()
  expect(screen.queryByRole('link',{name:'Explore work'})).toBeNull()
 })
 it('marks Explore as the current page on Home, not About (UX_UI_AUDIT G-15)',()=>{
  renderRoute('/')
  const nav=screen.getByRole('navigation',{name:'Main navigation'})
  expect(within(nav).getByRole('link',{name:'Explore'})).toHaveAttribute('aria-current','page')
  expect(within(nav).getByRole('link',{name:'About'})).not.toHaveAttribute('aria-current')
 })
 it('shows the shape of the grid while the first work loads (UX_UI_AUDIT G-6)',async()=>{
  feedMock.mockReset().mockReturnValue(new Promise(()=>{}))
  renderRoute('/')
  expect(await screen.findByRole('status',{name:''})).toHaveTextContent('Loading work…')
  expect(screen.getByText('Loading work…')).toHaveClass('sr-only')
 })
 it('keeps the Home search on Home with URL filters',async()=>{
  const user=userEvent.setup()
  const {router}=renderRoute('/?location=kabankalan-city')
  await user.type(screen.getByLabelText('Search work and suppliers'),'photographer{Enter}')
  await waitFor(()=>expect(router.state.location.search).toBe('?location=kabankalan-city&q=photographer'))
 })
 it('Explore on Home starts over: clears the search, scrolls to the top and reloads the work',async()=>{
  const user=userEvent.setup()
  const scrollTo=vi.spyOn(window,'scrollTo').mockImplementation(()=>{})
  const {router}=renderRoute('/?q=photographer')
  await waitFor(()=>expect(feedMock).toHaveBeenCalled())
  await user.click(within(screen.getByRole('navigation',{name:'Main navigation'})).getByRole('link',{name:'Explore'}))
  await waitFor(()=>expect(router.state.location.search).toBe(''))
  const homeCalls=()=>feedMock.mock.calls.filter(c=>!c[2]?.filters?.q).length
  await waitFor(()=>expect(homeCalls()).toBeGreaterThan(0))
  const before=homeCalls()
  // A second click while already on / still reloads, as Behance's Explore does.
  await user.click(within(screen.getByRole('navigation',{name:'Main navigation'})).getByRole('link',{name:'Explore'}))
  await waitFor(()=>expect(homeCalls()).toBeGreaterThan(before))
  expect(scrollTo).toHaveBeenCalledWith(0,0)
  scrollTo.mockRestore()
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
 it('shows the grid of real work and loads more with the cursor',async()=>{
  const user=userEvent.setup()
  feedMock.mockImplementation(async(_category:string,cursor:string|null)=>cursor==='abc'
   ?{data:[photo('01jfeed000000000000000002','Second Studio')],meta:{next_cursor:null,per_page:24}}
   :{data:[photo('01jfeed000000000000000001','Lens Studio')],meta:{next_cursor:'abc',per_page:24}})
  renderRoute('/')
  expect(await screen.findByRole('link',{name:'Lens Studio'})).toHaveAttribute('href','/suppliers/lens-studio')
  expect(screen.getByRole('img',{name:'Couple under trees'})).toHaveAttribute('width','800')
  // The photo opens the supplier profile at that photo (UI_UX_GUIDELINES §9).
  expect(screen.getByRole('img',{name:'Couple under trees'}).closest('a')).toHaveAttribute('href','/suppliers/lens-studio#photo-01jfeed000000000000000001')
  await user.click(screen.getByRole('button',{name:'Load more'}))
  expect(await screen.findByRole('link',{name:'Second Studio'})).toBeInTheDocument()
  expect(feedMock).toHaveBeenLastCalledWith('','abc',{followed:[],filters:{}})
  expect(screen.queryByRole('button',{name:'Load more'})).not.toBeInTheDocument()
 })
})
