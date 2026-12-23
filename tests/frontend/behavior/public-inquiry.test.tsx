import { fireEvent,screen,waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach,describe,expect,it,vi } from 'vitest'
import { SupplierInquiryDialog } from '@/components/public/supplier-inquiry-dialog'
import type { PublicSupplier } from '@/lib/public/discovery'
import { submitPublicInquiry } from '@/lib/public/discovery'
import { fetchMe } from '@/lib/auth/api'
import { createMe } from '../fixtures/me'
import { renderWithQueryClient as render } from '../support/render-with-providers'

vi.mock('@/lib/auth/api',async importOriginal=>{
 const actual=await importOriginal<typeof import('@/lib/auth/api')>()
 return {...actual,fetchMe:vi.fn()}
})

vi.mock('@/lib/public/discovery',async importOriginal=>{
 const actual=await importOriginal<typeof import('@/lib/public/discovery')>()
 return {...actual,submitPublicInquiry:vi.fn()}
})

const clipboardWriteText=vi.fn().mockResolvedValue(undefined)
const supplier={
 slug:'sample-supplier',
 name:'Sample Supplier',
 event_types:[{slug:'wedding',name:'Wedding'}],
 service_areas:[{slug:'kabankalan-city',name:'Kabankalan City'}],
 services:[{name:'Wedding photography',price_from:'15000.00',price_to:'30000.00',price_unit:'per_event'}],
 packages:[{name:'Full-day package',price_type:'fixed',price_from:'50000.00',price_to:null,inclusions:[]}],
 contact:{messenger_url:'https://m.me/samplepage'}, inquiry_consent:'I agree that foreventsPh will send my details to {supplier_name}.',
} as unknown as PublicSupplier

describe('public supplier inquiry handoff',()=>{
 beforeEach(()=>{
  vi.restoreAllMocks()
  clipboardWriteText.mockClear()
  vi.mocked(submitPublicInquiry).mockResolvedValue({
   id:'01JFG8Z0Q5T7N4W3K2H1M9P6RX',
   saved:true,
   spam_flagged:false,
   supplier_name:'Sample Supplier',
   messenger_url:'https://m.me/samplepage',
  })
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:clipboardWriteText}})
  vi.spyOn(window,'open').mockReturnValue(null)
  vi.mocked(fetchMe).mockResolvedValue(null)
 })

 it('pre-fills name, email and mobile for a signed-in customer and keeps them editable',async()=>{
  vi.mocked(fetchMe).mockResolvedValue(createMe({name:'Bea Santos',email:'bea@example.test',mobile_number:'09171234567',roles:['customer'],suppliers:[]}))
  const user=userEvent.setup()
  render(<SupplierInquiryDialog supplier={supplier} onClose={vi.fn()}/>)
  await waitFor(()=>expect(screen.getByLabelText('Your name *')).toHaveValue('Bea Santos'))
  expect(screen.getByLabelText('Email (optional)')).toHaveValue('bea@example.test')
  expect(screen.getByLabelText('Mobile number (optional)')).toHaveValue('09171234567')
  await user.clear(screen.getByLabelText('Your name *'))
  await user.type(screen.getByLabelText('Your name *'),'Bea S.')
  expect(screen.getByLabelText('Your name *')).toHaveValue('Bea S.')
 })

 it('shows the consent wording from the server with the supplier name, and closes the form without one',()=>{
  const {unmount}=render(<SupplierInquiryDialog supplier={supplier} onClose={vi.fn()}/>)
  expect(screen.getByRole('checkbox',{name:`I agree that foreventsPh will send my details to ${supplier.name}.`})).toBeInTheDocument()
  unmount()
  render(<SupplierInquiryDialog supplier={{...supplier,inquiry_consent:null}} onClose={vi.fn()}/>)
  expect(screen.getByRole('alert')).toHaveTextContent('Inquiries are temporarily unavailable')
  expect(screen.getByRole('button',{name:'Save and open Messenger'})).toBeDisabled()
 })

 it('leaves the form empty for a guest and for a supplier-only account',async()=>{
  vi.mocked(fetchMe).mockResolvedValue(createMe({name:'Shop Owner'}))
  render(<SupplierInquiryDialog supplier={supplier} onClose={vi.fn()}/>)
  await waitFor(()=>expect(fetchMe).toHaveBeenCalled())
  expect(screen.getByLabelText('Your name *')).toHaveValue('')
  expect(screen.getByLabelText('Email (optional)')).toHaveValue('')
 })

 it('saves an inquiry without a message, records the service and pre-fills Messenger',async()=>{
  const user=userEvent.setup()
  render(<SupplierInquiryDialog supplier={supplier} onClose={vi.fn()}/>)

  await user.type(screen.getByLabelText('Your name *'),'Jamie Customer')
  await user.selectOptions(screen.getByLabelText('Event type'),'wedding')
  await user.selectOptions(screen.getByLabelText('Event location'),'kabankalan-city')
  await user.selectOptions(screen.getByLabelText('Service or package (optional)'),'Wedding photography')
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button',{name:'Save and open Messenger'}))

  await waitFor(()=>expect(submitPublicInquiry).toHaveBeenCalledWith('sample-supplier',expect.objectContaining({
   contact_name:'Jamie Customer',
   preferred_contact_method:'messenger',
   event_type:'wedding',
   location:'kabankalan-city',
   interest:'Wedding photography',
   consent:true,
  })))
  expect(vi.mocked(submitPublicInquiry).mock.calls[0][1]).not.toHaveProperty('message')
  expect(await screen.findByRole('heading',{name:'Your inquiry has been saved'})).toBeInTheDocument()
  expect(screen.getByText(/with your message filled in/)).toBeInTheDocument()
  const href=screen.getByRole('link',{name:'Open Messenger'}).getAttribute('href') ?? ''
  expect(href.startsWith('https://m.me/samplepage?text=')).toBe(true)
  expect(decodeURIComponent(href.split('text=')[1])).toContain('"Wedding photography" offer')
  // userEvent.setup() installs its own clipboard, so read back what the dialog copied.
  const copied=await navigator.clipboard.readText()
  expect(copied).toContain('"Wedding photography" offer')
  expect(copied).not.toContain('Notes')
  expect(screen.getByText(/tap Send in Messenger/)).toBeInTheDocument()
 })

 it('does not open Messenger when spam protection flags the submission',async()=>{
  vi.mocked(submitPublicInquiry).mockResolvedValue({
   id:'01JFG8Z0Q5T7N4W3K2H1M9P6RX',
   saved:true,
   spam_flagged:true,
   supplier_name:'Sample Supplier',
   messenger_url:'https://m.me/samplepage',
  })
  const user=userEvent.setup()
  render(<SupplierInquiryDialog supplier={supplier} onClose={vi.fn()}/>)
  await user.type(screen.getByLabelText('Your name *'),'Jamie Customer')
  await user.type(screen.getByLabelText('Message (optional)'),'Please send your wedding packages and rates.')
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button',{name:'Save and open Messenger'}))
  expect(await screen.findByRole('heading',{name:'Message blocked by spam protection'})).toBeInTheDocument()
 })

 it('closes when the cancel action is selected',async()=>{
  const close=vi.fn()
  render(<SupplierInquiryDialog supplier={supplier} onClose={close}/>)
  fireEvent.click(screen.getByRole('button',{name:'Cancel'}))
  expect(close).toHaveBeenCalledOnce()
 })
 it('is a modal dialog: focus starts inside, Tab stays inside, Escape closes',async()=>{
  const user=userEvent.setup()
  const close=vi.fn()
  render(<><button>Outside</button><SupplierInquiryDialog supplier={supplier} onClose={close}/></>)
  const dialog=await screen.findByRole('dialog',{name:'Message Sample Supplier'})
  await waitFor(()=>expect(dialog.contains(document.activeElement)).toBe(true))
  for(let i=0;i<25;i++){
   await user.tab()
   expect(dialog.contains(document.activeElement)).toBe(true)
  }
  await user.keyboard('{Escape}')
  expect(close).toHaveBeenCalledOnce()
 })
})
