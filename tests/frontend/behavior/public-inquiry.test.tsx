import { QueryClient,QueryClientProvider } from '@tanstack/react-query'
import { fireEvent,render as plainRender,screen,waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach,describe,expect,it,vi } from 'vitest'
import { installFieldMessages } from '@/lib/field-messages'
import { SupplierInquiryDialog } from '@/components/public/supplier-inquiry-dialog'
import type { PublicSupplier } from '@/lib/public/discovery'
import { getAvailabilityOn,submitPublicInquiry } from '@/lib/public/discovery'
import { ApiError } from '@/lib/api'
import { fetchMe } from '@/lib/auth/api'
import { myInquiriesKey } from '@/lib/public/my-inquiries'
import { createPlan } from '../fixtures/event-plan'
import { createMe } from '../fixtures/me'
import { renderWithQueryClient as render } from '../support/render-with-providers'

vi.mock('@/lib/auth/api',async importOriginal=>{
 const actual=await importOriginal<typeof import('@/lib/auth/api')>()
 return {...actual,fetchMe:vi.fn()}
})

vi.mock('@/lib/public/discovery',async importOriginal=>{
 const actual=await importOriginal<typeof import('@/lib/public/discovery')>()
 return {...actual,submitPublicInquiry:vi.fn(),getAvailabilityOn:vi.fn(async()=>'not_set')}
})

vi.mock('@/lib/taxonomy/public',async importOriginal=>{
 const actual=await importOriginal<typeof import('@/lib/taxonomy/public')>()
 return {...actual,listEventTypes:vi.fn(async()=>[{slug:'birthday',name:'Birthday'}])}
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

 it('offers every kind of event when the supplier listed none',async()=>{
  render(<SupplierInquiryDialog supplier={{...supplier,event_types:[]}} onClose={vi.fn()}/>)
  expect(await screen.findByRole('option',{name:'Birthday'})).toBeInTheDocument()
 })

 it('shows the consent wording from the server with the supplier name, and closes the form without one',()=>{
  const {unmount}=render(<SupplierInquiryDialog supplier={supplier} onClose={vi.fn()}/>)
  expect(screen.getByRole('checkbox',{name:`I agree that foreventsPh will send my details to ${supplier.name}.`})).toBeInTheDocument()
  unmount()
  render(<SupplierInquiryDialog supplier={{...supplier,inquiry_consent:null}} onClose={vi.fn()}/>)
  expect(screen.getByRole('alert')).toHaveTextContent('Inquiries are temporarily unavailable')
  expect(screen.getByRole('button',{name:'Send and open Messenger'})).toBeDisabled()
 })

 it('leaves the form empty for a guest and for a supplier-only account',async()=>{
  vi.mocked(fetchMe).mockResolvedValue(createMe({name:'Shop Owner'}))
  render(<SupplierInquiryDialog supplier={supplier} onClose={vi.fn()}/>)
  await waitFor(()=>expect(fetchMe).toHaveBeenCalled())
  expect(screen.getByLabelText('Your name *')).toHaveValue('')
  expect(screen.getByLabelText('Email')).toHaveValue('')
 })

 it('asks a guest for a mobile number or email before anything is sent, and a customer for neither',async()=>{
  const user=userEvent.setup()
  const remove=installFieldMessages()
  const guest=render(<SupplierInquiryDialog supplier={{...supplier,slug:'no-contact'}} onClose={vi.fn()}/>)
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))
  // Everything that is missing at once, not one after the other.
  for(const text of ['Enter your name.','Add your mobile number or email, so Sample Supplier can reply.','Tick this box to send your inquiry.']) expect(screen.getByText(text)).toBeInTheDocument()
  expect(screen.getByLabelText('Your name *')).toHaveFocus()
  await user.type(screen.getByLabelText('Your name *'),'Jamie')
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))
  expect(screen.getByLabelText(/^Mobile number/)).toHaveFocus()
  expect(window.open).not.toHaveBeenCalled()
  expect(submitPublicInquiry).not.toHaveBeenCalled()
  // Either one is enough.
  await user.type(screen.getByLabelText('Email'),'jamie@example')
  await waitFor(()=>expect(screen.queryByText(/^Add your mobile number or email/)).toBeNull())
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))
  expect(screen.getByText('Enter an email address like name@example.com.')).toBeInTheDocument()
  await user.type(screen.getByLabelText(/^Email/),'.test')
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))
  await waitFor(()=>expect(submitPublicInquiry).toHaveBeenCalledTimes(1))
  guest.unmount()
  remove()

  vi.mocked(fetchMe).mockResolvedValue(createMe({name:'Bea Santos',email:'bea@example.test',roles:['customer'],suppliers:[]}))
  render(<SupplierInquiryDialog supplier={{...supplier,slug:'no-contact-customer'}} onClose={vi.fn()}/>)
  await user.clear(await screen.findByLabelText('Email (optional)'))
  await user.clear(screen.getByLabelText('Mobile number (optional)'))
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))
  await waitFor(()=>expect(submitPublicInquiry).toHaveBeenCalledTimes(2))
 })

 it('says before sending that the supplier cannot take the date, and still lets the customer send',async()=>{
  vi.mocked(getAvailabilityOn).mockResolvedValue('unavailable')
  render(<SupplierInquiryDialog supplier={supplier} onClose={vi.fn()}/>)
  const date=`${new Date().getFullYear()+1}-06-12`
  fireEvent.change(screen.getByLabelText(/^Event date/),{target:{value:date}})
  expect(await screen.findByText(/marked this date as not available/)).toBeInTheDocument()
  expect(getAvailabilityOn).toHaveBeenCalledWith('sample-supplier',date)
  expect(screen.getByRole('button',{name:'Send and open Messenger'})).toBeEnabled()
 })

 it('starts with the date of the search and never calls a date without an answer free',async()=>{
  vi.mocked(getAvailabilityOn).mockResolvedValue('not_set')
  const date=`${new Date().getFullYear()+1}-06-12`
  render(<SupplierInquiryDialog supplier={supplier} date={date} onClose={vi.fn()}/>)
  expect(screen.getByLabelText(/^Event date/)).toHaveValue(date)
  expect(await screen.findByText(/has not said whether this date is free/)).toBeInTheDocument()
  expect(screen.queryByText(/as available/)).not.toBeInTheDocument()
 })

 it('sends the start time and starts with the one of the plan',async()=>{
  const user=userEvent.setup()
  const own={...supplier,slug:'with-a-time'}
  render(<SupplierInquiryDialog supplier={own} plan={createPlan({event_time:'15:00'})} onClose={vi.fn()}/>)
  const time=screen.getByLabelText('Start time')
  expect(time).toHaveValue('15:00')
  fireEvent.change(time,{target:{value:'16:30'}})
  await user.type(screen.getByLabelText('Your name *'),'Jamie Customer')
  await user.type(screen.getByLabelText('Mobile number'),'09171234567')
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))
  await waitFor(()=>expect(submitPublicInquiry).toHaveBeenCalledWith('with-a-time',expect.objectContaining({event_time:'16:30'})))
 })

 it('saves an inquiry without a message, records the service and pre-fills Messenger',async()=>{
  const user=userEvent.setup()
  render(<SupplierInquiryDialog supplier={supplier} onClose={vi.fn()}/>)

  await user.type(screen.getByLabelText('Your name *'),'Jamie Customer')
  await user.type(screen.getByLabelText('Mobile number'),'09171234567')
  await user.selectOptions(screen.getByLabelText('Event type'),'wedding')
  await user.selectOptions(screen.getByLabelText('Event location'),'kabankalan-city')
  await user.selectOptions(screen.getByLabelText('Service or package (optional)'),'service:Wedding photography')
  await user.click(screen.getByRole('checkbox'))
  const status=screen.getByRole('status')
  expect(status).toBeEmptyDOMElement()
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))

  await waitFor(()=>expect(submitPublicInquiry).toHaveBeenCalledWith('sample-supplier',expect.objectContaining({
   contact_name:'Jamie Customer',
   preferred_contact_method:'messenger',
   event_type:'wedding',
   location:'kabankalan-city',
   interest:'Wedding photography',
   consent:true,
  })))
  expect(vi.mocked(submitPublicInquiry).mock.calls[0][1]).not.toHaveProperty('message')
  expect(await screen.findByRole('heading',{name:'Your inquiry is sent'})).toBeInTheDocument()
  // The same region was there, empty, before: that is what makes screen readers announce it.
  expect(screen.getByRole('status')).toBe(status)
  expect(status).toHaveTextContent('Your inquiry is sent')
  expect(status).toHaveTextContent('it is already copied')
  expect(screen.getByText(/message filled in|message is filled in/)).toBeInTheDocument()
  const href=screen.getByRole('link',{name:'Open Messenger'}).getAttribute('href') ?? ''
  expect(href.startsWith('https://m.me/samplepage?text=')).toBe(true)
  expect(decodeURIComponent(href.split('text=')[1])).toContain('"Wedding photography" offer')
  // userEvent.setup() installs its own clipboard, so read back what the dialog copied.
  const copied=await navigator.clipboard.readText()
  expect(copied).toContain('"Wedding photography" offer')
  expect(copied).not.toContain('Notes')
  expect(screen.getByText(/sent only when you tap Send there/)).toBeInTheDocument()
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
  await user.type(screen.getByLabelText('Mobile number'),'09171234567')
  await user.type(screen.getByLabelText('Message (optional)'),'Please send your wedding packages and rates.')
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))
  expect(await screen.findByRole('alert')).toHaveTextContent('Message blocked by spam protection')
  // The typed text is still there to correct; consent is asked again.
  await user.click(screen.getByRole('button',{name:'Edit message'}))
  expect(screen.getByLabelText('Message (optional)')).toHaveValue('Please send your wedding packages and rates.')
  expect(screen.getByRole('checkbox')).not.toBeChecked()
 })

 it('keeps what was typed when the form is closed, and names the field that failed',async()=>{
  const user=userEvent.setup()
  const own={...supplier,slug:'draft-supplier'} as PublicSupplier
  const first=render(<SupplierInquiryDialog supplier={own} onClose={vi.fn()}/>)
  await user.type(screen.getByLabelText('Your name *'),'Jamie')
  await user.type(screen.getByLabelText('Mobile number'),'1234567')
  first.unmount()
  render(<SupplierInquiryDialog supplier={own} onClose={vi.fn()}/>)
  expect(screen.getByLabelText('Your name *')).toHaveValue('Jamie')
  expect(screen.getByLabelText('Mobile number')).toHaveValue('1234567')

  vi.mocked(submitPublicInquiry).mockRejectedValue(new ApiError({message:'The submitted data is invalid.',status:422,code:'VALIDATION_ERROR',details:{contact_mobile:['Enter a Philippine mobile number.']}}))
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))
  expect(await screen.findByRole('alert')).toHaveTextContent('Enter a Philippine mobile number.')
  // At the field, not only near the button (WP-9.34).
  const mobile=screen.getByLabelText('Mobile number')
  expect(mobile).toHaveFocus()
  expect(mobile).toHaveAccessibleDescription('Enter a Philippine mobile number.')
  await user.type(mobile,'6')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()

  // A problem without a field of its own still shows.
  vi.mocked(submitPublicInquiry).mockRejectedValue(new ApiError({message:'The submitted data is invalid.',status:422,code:'VALIDATION_ERROR',details:{location:['This place is closed.']}}))
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))
  expect(await screen.findByRole('alert')).toHaveTextContent('This place is closed.')
 })

 it('tells a guest where the answer arrives',async()=>{
  const user=userEvent.setup()
  render(<SupplierInquiryDialog supplier={{...supplier,slug:'reply-supplier'}} onClose={vi.fn()}/>)
  await user.type(screen.getByLabelText('Your name *'),'Jamie')
  await user.type(screen.getByLabelText('Mobile number'),'09171234567')
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))
  expect(await screen.findByText(/can answer you in Messenger or at 09171234567/)).toBeInTheDocument()
  expect(screen.getByRole('link',{name:/The supplier does not answer/})).toHaveAttribute('href','/help#no-reply')
 })

 it('shortens only long notes in the Messenger link and says plainly when Messenger did not open',async()=>{
  const user=userEvent.setup()
  render(<SupplierInquiryDialog supplier={{...supplier,slug:'long-notes'}} onClose={vi.fn()}/>)
  await user.type(screen.getByLabelText('Your name *'),'Jamie Customer')
  await user.type(screen.getByLabelText('Mobile number'),'09171234567')
  fireEvent.change(screen.getByLabelText('Message (optional)'),{target:{value:'🎉'.repeat(2000)}})
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))
  const href=(await screen.findByRole('link',{name:'Open Messenger'})).getAttribute('href') ?? ''
  const text=decodeURIComponent(href.split('text=')[1])
  expect(text.length).toBeLessThanOrEqual(1500)
  expect(text).toContain('Name: Jamie Customer')
  expect(text).toContain('Ref: 01JFG8Z0Q5T7N4W3K2H1M9P6RX')
  expect(screen.queryByText(/Messenger opened in a new tab/)).toBeNull()
 })

 it('refreshes My inquiries after sending',async()=>{
  const user=userEvent.setup()
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}})
  client.setQueryData(myInquiriesKey,{data:[]})
  plainRender(<QueryClientProvider client={client}><SupplierInquiryDialog supplier={supplier} onClose={vi.fn()}/></QueryClientProvider>)
  await user.type(screen.getByLabelText('Your name *'),'Jamie Customer')
  await user.type(screen.getByLabelText('Mobile number'),'09171234567')
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))
  await screen.findByRole('heading',{name:'Your inquiry is sent'})
  expect(client.getQueryState(myInquiriesKey)?.isInvalidated).toBe(true)
 })

 it('takes the earliest event date from the Manila calendar on the day the form opens',()=>{
  vi.useFakeTimers({toFake:['Date'],now:new Date('2026-12-24T15:59:00Z')}) // 23:59 in Manila
  try{
   const first=render(<SupplierInquiryDialog supplier={supplier} onClose={vi.fn()}/>)
   expect(screen.getByLabelText('Event date')).toHaveAttribute('min','2026-12-24')
   first.unmount()
   vi.setSystemTime(new Date('2026-12-24T16:01:00Z'))
   render(<SupplierInquiryDialog supplier={supplier} onClose={vi.fn()}/>)
   expect(screen.getByLabelText('Event date')).toHaveAttribute('min','2026-12-25')
  }finally{vi.useRealTimers()}
 })

 it('closes when the cancel action is selected',async()=>{
  const close=vi.fn()
  render(<SupplierInquiryDialog supplier={supplier} onClose={close}/>)
  fireEvent.click(screen.getByRole('button',{name:'Cancel'}))
  expect(close).toHaveBeenCalledOnce()
 })

 it('fills in what the picked offer says, never the date or guests, and keeps an own message',async()=>{
  const user=userEvent.setup()
  const own={...supplier,slug:'prefill-supplier',event_types:[{slug:'debut',name:'Debut'},{slug:'wedding',name:'Wedding'}],
   packages:[{name:'Whole wedding',full_event:'Wedding',price_type:'fixed',price_from:'50000.00',price_to:null,inclusions:[]}]} as unknown as PublicSupplier
  const first=render(<SupplierInquiryDialog supplier={own} interest="package:Whole wedding" onClose={vi.fn()}/>)
  expect(screen.getByLabelText('Service or package (optional)')).toHaveValue('package:Whole wedding')
  expect(screen.getByLabelText('Event type')).toHaveValue('wedding')
  expect(screen.getByLabelText('Event location')).toHaveValue('kabankalan-city')
  const message=screen.getByLabelText('Message (optional)')
  expect((message as HTMLTextAreaElement).value).toContain('which suppliers will do my event')
  for(const label of ['Event date','Estimated guests']) expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe('')
  await user.clear(message)
  await user.type(message,'My own words')
  first.unmount()
  const second=render(<SupplierInquiryDialog supplier={own} interest="service:Wedding photography" onClose={vi.fn()}/>)
  expect(screen.getByLabelText('Message (optional)')).toHaveValue('My own words')
  second.unmount()
  // The general Message button knows no offer, so it fills in nothing.
  render(<SupplierInquiryDialog supplier={{...own,slug:'prefill-none'}} onClose={vi.fn()}/>)
  expect(screen.getByLabelText('Message (optional)')).toHaveValue('')
  expect(screen.getByLabelText('Event location')).toHaveValue('')
 })
 it('keeps a changed event type and an emptied message of the same offer',async()=>{
  const user=userEvent.setup()
  const own={...supplier,slug:'redraft-supplier',event_types:[{slug:'birthday',name:'Birthday'},{slug:'wedding',name:'Wedding'}],
   packages:[{name:'Whole wedding',full_event:'Wedding',price_type:'fixed',price_from:'50000.00',price_to:null,inclusions:[]}]} as unknown as PublicSupplier
  const first=render(<SupplierInquiryDialog supplier={own} interest="package:Whole wedding" onClose={vi.fn()}/>)
  await user.selectOptions(screen.getByLabelText('Event type'),'birthday')
  await user.clear(screen.getByLabelText('Message (optional)'))
  first.unmount()
  render(<SupplierInquiryDialog supplier={own} interest="package:Whole wedding" onClose={vi.fn()}/>)
  expect(screen.getByLabelText('Event type')).toHaveValue('birthday')
  expect(screen.getByLabelText('Message (optional)')).toHaveValue('')
 })
 it('offers budgets made from the listed price, and a lower one only on purpose',async()=>{
  const user=userEvent.setup()
  const own={...supplier,slug:'budget-supplier',packages:[
   {name:'Range',price_type:'range',price_from:'100000.00',price_to:'150000.00',price_basis:'per event',inclusions:[]},
   {name:'Fixed',price_type:'fixed',price_from:'50000.00',price_to:null,inclusions:[]},
   {name:'Menu',price_type:'fixed',price_from:'450.00',price_to:null,price_basis:'per head',inclusions:[]},
  ]} as unknown as PublicSupplier
  render(<SupplierInquiryDialog supplier={own} interest="package:Range" onClose={vi.fn()}/>)
  const budget=screen.getByLabelText(/^Your budget/)
  expect(budget).toHaveValue('')
  expect([...(budget as HTMLSelectElement).options].map((option)=>option.text)).toEqual(['Not sure yet','₱100,000 (starting price)','₱125,000','₱150,000 (highest price)','Less than ₱100,000'])
  expect(screen.queryByLabelText(/amount/)).toBeNull()

  // A fixed price is filled in; a price per head is no budget, so there the box stays free.
  const offer=screen.getByLabelText('Service or package (optional)')
  await user.selectOptions(offer,'package:Fixed')
  expect(screen.getByLabelText(/^Your budget/)).toHaveValue('50000')
  await user.selectOptions(offer,'package:Menu')
  expect(screen.getByLabelText('Estimated budget (PHP)')).toHaveValue(null)

  await user.selectOptions(offer,'package:Range')
  await user.type(screen.getByLabelText('Your name *'),'Jamie')
  await user.type(screen.getByLabelText('Mobile number'),'09171234567')
  await user.click(screen.getByRole('checkbox'))
  await user.selectOptions(screen.getByLabelText(/^Your budget/),'125000')
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))
  await waitFor(()=>expect(submitPublicInquiry).toHaveBeenLastCalledWith('budget-supplier',expect.objectContaining({interest:'Range',budget:125000})))
 })
 it('sends a lower budget the customer chose to give',async()=>{
  const user=userEvent.setup()
  render(<SupplierInquiryDialog supplier={{...supplier,slug:'budget-lower'}} interest="package:Full-day package" onClose={vi.fn()}/>)
  await user.type(screen.getByLabelText('Your name *'),'Jamie')
  await user.type(screen.getByLabelText('Mobile number'),'09171234567')
  await user.click(screen.getByRole('checkbox'))
  await user.selectOptions(screen.getByLabelText(/^Your budget/),'lower')
  await user.type(screen.getByLabelText(/^Your amount/),'40000')
  await user.click(screen.getByRole('button',{name:'Send and open Messenger'}))
  await waitFor(()=>expect(submitPublicInquiry).toHaveBeenLastCalledWith('budget-lower',expect.objectContaining({budget:40000})))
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
