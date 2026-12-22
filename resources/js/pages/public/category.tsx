import { useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { useSearchParams } from '@/hooks/use-search-params'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { DiscoveryFilters,type FilterValues } from '@/components/public/discovery-filters'
import { SupplierResults } from '@/components/public/supplier-results'
import { discoveryKeys,getCategory,listCategorySuppliers } from '@/lib/public/discovery'
export function CategoryPage({ slug }: { slug: string }){
 const [params,setParams]=useSearchParams()
 const values:FilterValues={q:params.get('q')??'',category:'',location:params.get('location')??'',event:params.get('event')??'',sort:(params.get('sort')??'relevance') as FilterValues['sort'],verified:params.get('verified')??'',max_price:params.get('max_price')??''}
 const page=Number(params.get('page')??1)
 const category=useQuery({queryKey:discoveryKeys.category(slug),queryFn:()=>getCategory(slug),enabled:!!slug})
 const results=useQuery({queryKey:['category-suppliers',slug,values,page],queryFn:()=>listCategorySuppliers(slug,{...values,page}),enabled:!!slug})
 usePublicSeo(category.data?.name? `${category.data.name} suppliers`:'Category suppliers',category.data?.description??'Explore published event suppliers in this category.')
 const apply=(next:FilterValues)=>{const p=new URLSearchParams();for(const key of ['q','location','event','sort','verified','max_price'] as const)if(next[key])p.set(key,next[key]);setParams(p)}
 if(category.isError)return <div className="mx-auto max-w-7xl px-4 py-16"><h1 className="text-2xl font-semibold">Category not available</h1><p className="mt-2 text-muted-foreground">This category is inactive or has no published suppliers.</p><Link href="/?view=suppliers" className="mt-4 inline-block underline">Browse all suppliers</Link></div>
 return <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8"><Link href="/?view=suppliers" className="text-sm text-brand-strong underline">Explore suppliers</Link><h1 className="mt-3 text-3xl font-semibold">{category.data?.name??'Loading category…'}</h1>{category.data?.description&&<p className="mt-2 max-w-2xl text-muted-foreground">{category.data.description}</p>}<div className="mt-7"><DiscoveryFilters key={params.toString()} values={values} onChange={apply} showCategory={false}/></div>{results.isPending?<p role="status" className="py-12 text-muted-foreground">Loading suppliers…</p>:results.isError?<p role="alert" className="py-12 text-destructive">Unable to load this category. Please try again.</p>:<div className="mt-6"><SupplierResults result={results.data} onPage={n=>{const p=new URLSearchParams(params);p.set('page',String(n));setParams(p)}}/></div>}</div>
}

export default CategoryPage
