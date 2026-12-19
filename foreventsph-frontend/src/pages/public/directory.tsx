import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { DiscoveryFilters, type FilterValues } from '@/components/public/discovery-filters'
import { SupplierResults } from '@/components/public/supplier-results'
import { discoveryKeys, listSuppliers } from '@/lib/public/discovery'
const defaults: FilterValues = { q: '', category: '', location: '', event: '', sort: 'relevance', verified: '', max_price: '' }
export function DirectoryPage() {
  const [params,setParams]=useSearchParams()
  const values=useMemo<FilterValues>(()=>({q:params.get('q')??'',category:params.get('category')??'',location:params.get('location')??'',event:params.get('event')??'',sort:(params.get('sort')??'relevance') as FilterValues['sort'],verified:params.get('verified')??'',max_price:params.get('max_price')??''}),[params])
  const page=Number(params.get('page')??1); const filters={...values,page}
  usePublicSeo('Explore event suppliers','Search published event suppliers by service, location, budget, and verification status.')
  const query=useQuery({queryKey:discoveryKeys.list(filters),queryFn:()=>listSuppliers(filters)})
  const apply=(next:FilterValues)=>{const p=new URLSearchParams();Object.entries(next).forEach(([k,v])=>{if(v&&v!==defaults[k as keyof FilterValues])p.set(k,v)});setParams(p)}
  const changePage=(next:number)=>{const p=new URLSearchParams(params);p.set('page',String(next));setParams(p);window.scrollTo({top:0,behavior:'smooth'})}
  return <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8"><p className="text-sm text-muted-foreground">Discover local professionals</p><h1 className="mt-1 text-3xl font-semibold">Explore suppliers</h1><p className="mt-2 text-muted-foreground">Search services, browse portfolios, and find suppliers serving your event location.</p><div className="mt-7"><DiscoveryFilters key={params.toString()} values={values} onChange={apply}/></div>
    {query.isPending?<p role="status" className="py-12 text-sm text-muted-foreground">Loading suppliers…</p>:query.isError?<div role="alert" className="py-12 text-sm text-destructive">{query.error.message} <button onClick={()=>query.refetch()} className="ml-2 underline">Try again</button></div>:<><p className="py-5 text-sm text-muted-foreground">{query.data.meta.total} suppliers found</p><SupplierResults result={query.data} onPage={changePage}/></>}
  </div>
}
