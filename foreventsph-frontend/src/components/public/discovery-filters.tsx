import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { listCategories,listEventTypes,listLocations,publicTaxonomyKeys } from '@/lib/taxonomy/public'
export type FilterValues={q:string;category:string;location:string;event:string;sort:'relevance'|'newest'|'price_low'|'price_high';verified:string;max_price:string}
export function DiscoveryFilters({values,onChange,showCategory=true,showLocation=true,showKeyword=true,showSort=true}:{values:FilterValues;onChange:(values:FilterValues)=>void;showCategory?:boolean;showLocation?:boolean;showKeyword?:boolean;showSort?:boolean}){
 const categories=useQuery({queryKey:publicTaxonomyKeys.categories,queryFn:listCategories})
 const locations=useQuery({queryKey:publicTaxonomyKeys.locations,queryFn:listLocations})
 const events=useQuery({queryKey:publicTaxonomyKeys.eventTypes,queryFn:listEventTypes})
 const [draft,setDraft]=useState(values)
 const update=(key:Exclude<keyof FilterValues,'sort'>,value:string)=>setDraft(current=>({...current,[key]:value}))
 return <form onSubmit={event=>{event.preventDefault();onChange(draft)}} className="grid gap-3 rounded-xl border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
  {showKeyword&&<label className="flex flex-col gap-1.5 text-sm sm:col-span-2 lg:col-span-2">Keyword<input value={draft.q} onChange={e=>update('q',e.target.value)} placeholder="e.g. wedding photographer" className="h-11 rounded-lg border border-input px-3 text-base"/></label>}
  {showCategory&&<label className="flex flex-col gap-1.5 text-sm">Category<select value={draft.category} onChange={e=>update('category',e.target.value)} className="h-11 rounded-lg border border-input bg-white px-3 text-base"><option value="">All categories</option>{categories.data?.map(item=><option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>}
  {showLocation&&<label className="flex flex-col gap-1.5 text-sm">Location<select value={draft.location} onChange={e=>update('location',e.target.value)} className="h-11 rounded-lg border border-input bg-white px-3 text-base"><option value="">All locations</option>{locations.data?.map(item=><option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>}
  <label className="flex flex-col gap-1.5 text-sm">Event type<select value={draft.event} onChange={e=>update('event',e.target.value)} className="h-11 rounded-lg border border-input bg-white px-3 text-base"><option value="">Any event</option>{events.data?.map(item=><option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
  <label className="flex flex-col gap-1.5 text-sm">Price up to (₱)<input inputMode="decimal" value={draft.max_price} onChange={e=>update('max_price',e.target.value)} placeholder="Any budget" className="h-11 rounded-lg border border-input px-3 text-base"/></label>
  {showSort&&<label className="flex flex-col gap-1.5 text-sm">Sort by<select value={draft.sort} onChange={e=>setDraft(current=>({...current,sort:e.target.value as FilterValues['sort']}))} className="h-11 rounded-lg border border-input bg-white px-3 text-base"><option value="relevance">Recommended</option><option value="newest">Recently published</option><option value="price_low">Price: low to high</option><option value="price_high">Price: high to low</option></select></label>}
  <div className="flex items-end gap-3 sm:col-span-2 lg:col-span-6"><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={draft.verified==='1'} onChange={e=>update('verified',e.target.checked?'1':'')} className="size-4 accent-[var(--brand)]"/>Verified suppliers</label><button className="ml-auto min-h-11 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground" type="submit">Apply filters</button></div>
 </form>
}
