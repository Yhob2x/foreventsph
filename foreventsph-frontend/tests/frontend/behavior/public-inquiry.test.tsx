import { fireEvent,render,screen,waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach,describe,expect,it,vi } from 'vitest'
import { SupplierInquiryDialog } from '@/components/public/supplier-inquiry-dialog'
import type { PublicSupplier } from '@/lib/public/discovery'
import { submitPublicInquiry } from '@/lib/public/discovery'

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
 contact:{messenger_url:'https://m.me/samplepage'},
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
 })

 it('saves a guest inquiry, copies the formatted message and provides a Messenger fallback',async()=>{
  const user=userEvent.setup()
  render(<SupplierInquiryDialog supplier={supplier} onClose={vi.fn()}/>)

  await user.type(screen.getByLabelText('Your name *'),'Jamie Customer')
  await user.selectOptions(screen.getByLabelText('Event type'),'wedding')
  await user.selectOptions(screen.getByLabelText('Event location'),'kabankalan-city')
  await user.type(screen.getByLabelText('Your message *'),'Please send your wedding packages and rates.')
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button',{name:'Save and open Messenger'}))

  await waitFor(()=>expect(submitPublicInquiry).toHaveBeenCalledWith('sample-supplier',expect.objectContaining({
   contact_name:'Jamie Customer',
   preferred_contact_method:'messenger',
   event_type:'wedding',
   location:'kabankalan-city',
   consent:true,
  })))
  expect(await screen.findByRole('heading',{name:'Your inquiry has been saved'})).toBeInTheDocument()
  expect(screen.getByText(/Your message was copied/)).toBeInTheDocument()
  expect(screen.getByRole('link',{name:'Open Messenger'})).toHaveAttribute('href','https://m.me/samplepage')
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
  await user.type(screen.getByLabelText('Your message *'),'Please send your wedding packages and rates.')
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
})
