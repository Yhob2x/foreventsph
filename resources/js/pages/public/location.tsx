import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { useSearchParams } from '@/hooks/use-search-params'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { DiscoveryFilters,type FilterValues } from '@/components/public/discovery-filters'
import { SupplierResults } from '@/components/public/supplier-results'
import { discoveryKeys,getLocation,listLocationSuppliers } from '@/lib/public/discovery'
export function LocationPage({ slug }: { slug: string }){
 const [params,setParams]=useSearchParams()
 const values:FilterValues={q:params.get('q')??'',category:params.get('category')??'',location:'',event:params.get('event')??'',sort:(params.get('sort')??'relevance') as FilterValues['sort'],verified:params.get('verified')??'',max_price:params.get('max_price')??''}
 const page=Number(params.get('page')??1)
 const location=useQuery({queryKey:discoveryKeys.location(slug),queryFn:()=>getLocation(slug),enabled:!!slug})
 const results=useQuery({queryKey:['location-suppliers',slug,values,page],queryFn:()=>listLocationSuppliers(slug,{...values,page}),enabled:!!slug})
 usePublicSeo(location.data?.name? `Event suppliers in ${location.data.name}`:'Suppliers by location',location.data? `Browse published event suppliers serving ${location.data.name}.`:'Explore local event suppliers by location.')
 const apply=(next:FilterValues)=>{const p=new URLSearchParams();for(const key of ['q','category','event','sort','verified','max_price'] as const)if(next[key])p.set(key,next[key]);setParams(p)}
 if(location.isError || (results.data?.meta.total===0 && !values.q && !values.category && !values.event && !values.max_price && !values.verified))return <div className="mx-auto max-w-7xl px-4 py-16"><h1 className="text-2xl font-semibold">Location not available</h1><p className="mt-2 text-muted-foreground">This location is not active or has no public supplier listing yet.</p><Link href="/?view=suppliers" className="mt-4 inline-block underline">Browse all suppliers</Link></div>
 return <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8"><Link href="/?view=suppliers" className="text-sm text-brand-strong underline">Explore suppliers</Link><h1 className="mt-3 text-3xl font-semibold">Suppliers serving {location.data?.name??'…'}</h1>{location.data?.parent&&<p className="mt-2 text-muted-foreground">{location.data.parent.name}</p>}<div className="mt-7"><DiscoveryFilters key={params.toString()} values={values} onChange={apply} showLocation={false}/></div>{results.isPending?<p role="status" className="py-12 text-muted-foreground">Loading suppliers…</p>:results.isError?<p role="alert" className="py-12 text-destructive">Unable to load this location. Please try again.</p>:<div className="mt-6"><SupplierResults result={results.data} onPage={n=>{const p=new URLSearchParams(params);p.set('page',String(n));setParams(p)}}/></div>}</div>
}

export default LocationPage
