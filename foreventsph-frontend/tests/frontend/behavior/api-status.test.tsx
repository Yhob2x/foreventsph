import { screen } from '@testing-library/react'
import { beforeEach,describe,expect,it,vi } from 'vitest'
import { renderRoute } from '../support/render-with-providers'
import { listCategories,listLocations } from '@/lib/taxonomy/public'
import { listSuppliers } from '@/lib/public/discovery'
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
const suppliersMock=vi.mocked(listSuppliers)
describe('public homepage',()=>{
 beforeEach(()=>{
  categoryMock.mockReset().mockResolvedValue([{slug:'photography',name:'Photography',description:null,icon_key:null,published_supplier_count:3}])
  locationMock.mockReset().mockResolvedValue([])
  suppliersMock.mockReset().mockResolvedValue({data:[],meta:{current_page:1,last_page:1,per_page:12,total:0}})
 })
 it('shows the public discovery hero and supplier onboarding path',()=>{
  renderRoute('/')
  expect(screen.getByRole('heading',{level:1,name:'Find the people behind your best celebrations.'})).toBeInTheDocument()
  expect(screen.getAllByRole('link',{name:'Explore suppliers'})[0]).toHaveAttribute('href','/explore')
  expect(screen.getByRole('link',{name:'List your business'})).toHaveAttribute('href','/supplier/register')
 })
 it('shows categories only when they have published suppliers',async()=>{
  renderRoute('/')
  expect(await screen.findByRole('link',{name:'Photography'})).toHaveAttribute('href','/categories/photography')
 })
 it('does not invent supplier content when the directory is empty',async()=>{
  renderRoute('/')
  expect(await screen.findByRole('heading',{name:'Find the people behind your best celebrations.'})).toBeInTheDocument()
  expect(screen.queryByText('Recently published')).not.toBeInTheDocument()
 })
})
